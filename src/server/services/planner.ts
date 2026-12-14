import "server-only";
import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { weakConcepts } from "@/server/services/mastery";

export type PlanEventType = "exam" | "task" | "session" | "goal";
export type PlanEvent = typeof schema.studyEvents.$inferSelect;

export async function listEvents(userId: string, from: Date, to: Date) {
  const db = await getDb();
  return db
    .select()
    .from(schema.studyEvents)
    .where(and(eq(schema.studyEvents.userId, userId), gte(schema.studyEvents.startsAt, from), lte(schema.studyEvents.startsAt, to)))
    .orderBy(asc(schema.studyEvents.startsAt));
}

export async function upcoming(userId: string, opts: { types?: PlanEventType[]; days?: number; limit?: number } = {}) {
  const db = await getDb();
  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const to = new Date(now.getTime() + (opts.days ?? 60) * 86400_000);
  const rows = await db
    .select()
    .from(schema.studyEvents)
    .where(
      and(
        eq(schema.studyEvents.userId, userId),
        gte(schema.studyEvents.startsAt, start),
        lte(schema.studyEvents.startsAt, to),
        eq(schema.studyEvents.done, false),
        opts.types?.length ? sql`${schema.studyEvents.type} in ${opts.types}` : undefined,
      ),
    )
    .orderBy(asc(schema.studyEvents.startsAt))
    .limit(opts.limit ?? 20);
  return rows;
}

/** Reminders that are due now (shown in-app; push/email reminders are a pending integration). */
export async function dueReminders(userId: string) {
  const db = await getDb();
  const now = new Date();
  return db
    .select()
    .from(schema.studyEvents)
    .where(
      and(
        eq(schema.studyEvents.userId, userId),
        eq(schema.studyEvents.done, false),
        lte(schema.studyEvents.remindAt, now),
        gte(schema.studyEvents.startsAt, new Date(now.getTime() - 86400_000)),
      ),
    )
    .orderBy(asc(schema.studyEvents.startsAt))
    .limit(5);
}

export async function getOwnedEvent(userId: string, id: string) {
  const db = await getDb();
  const [e] = await db
    .select()
    .from(schema.studyEvents)
    .where(and(eq(schema.studyEvents.id, id), eq(schema.studyEvents.userId, userId)))
    .limit(1);
  return e ?? null;
}

/**
 * Builds a spaced study plan backwards from an exam date (expanding intervals: the closer the exam,
 * the denser the sessions), and gives each session a concrete, research-based activity:
 * first understanding (summary + tutor), then active recall (flashcards, questions), then interleaved
 * practice and finally a timed mock exam. Weak concepts in the subject are added to the notes.
 * Deterministic and local — it doesn't need AI.
 */
export function planSessions(examAt: Date, now: Date, opts: { hour?: number; minutes?: number } = {}) {
  const offsets = [1, 2, 4, 6, 9, 13, 18, 24]; // days before the exam
  const hour = opts.hour ?? 17;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const days = offsets
    .map((d) => {
      const t = new Date(examAt);
      t.setDate(t.getDate() - d);
      t.setHours(hour, 0, 0, 0);
      return t;
    })
    .filter((t) => t.getTime() > now.getTime() && t.getTime() >= startOfToday.getTime())
    .sort((a, b) => a.getTime() - b.getTime());
  const n = days.length;
  return days.map((startsAt, i) => {
    const phase = n === 1 ? 2 : i / (n - 1); // 0 → first session, 1 → day before the exam
    let kind: "comprension" | "recuerdo" | "practica" | "simulacro";
    if (i === n - 1 && n > 1) kind = "simulacro";
    else if (phase < 0.3) kind = "comprension";
    else if (phase < 0.65) kind = "recuerdo";
    else kind = "practica";
    if (n === 1) kind = "simulacro";
    const minutes = kind === "simulacro" ? 60 : opts.minutes ?? 45;
    return { startsAt, endsAt: new Date(startsAt.getTime() + minutes * 60_000), kind };
  });
}

const SESSION_TEXT: Record<string, { title: string; notes: string }> = {
  comprension: {
    title: "Entender el temario",
    notes: "Lee el resumen y el esquema de tus apuntes. Pregunta al tutor lo que no entiendas (modo «Desde cero»). Termina explicando el tema en voz alta con tus palabras.",
  },
  recuerdo: {
    title: "Recuerdo activo",
    notes: "Repasa tus flashcards y responde las preguntas de comprensión SIN mirar los apuntes. Después comprueba y apunta lo que fallaste.",
  },
  practica: {
    title: "Práctica mezclada",
    notes: "Haz ejercicios variados (mezcla temas, no por bloques). Usa las pistas solo si te atascas y pide al tutor que revise tus errores.",
  },
  simulacro: {
    title: "Simulacro de examen",
    notes: "Haz un examen de práctica cronometrado en condiciones reales. Revisa cada fallo con el tutor y repasa solo esos conceptos.",
  },
};

export async function generateExamPlan(userId: string, exam: PlanEvent) {
  const db = await getDb();
  const sessions = planSessions(exam.startsAt, new Date());
  const weak = exam.subject ? await weakConcepts(userId, 5, exam.subject) : [];
  const weakNote = weak.length ? `\n\nConceptos a reforzar según tu progreso: ${weak.map((w) => w.label).join(", ")}.` : "";
  await db.transaction(async (tx) => {
    await tx
      .delete(schema.studyEvents)
      .where(and(eq(schema.studyEvents.userId, userId), eq(schema.studyEvents.parentId, exam.id), eq(schema.studyEvents.done, false)));
    if (!sessions.length) return;
    await tx.insert(schema.studyEvents).values(
      sessions.map((s, i) => ({
        userId,
        type: "session" as const,
        title: `${SESSION_TEXT[s.kind].title} · ${exam.title}`,
        subject: exam.subject,
        notes: SESSION_TEXT[s.kind].notes + (s.kind !== "comprension" ? weakNote : "") + `\n\nSesión ${i + 1} de ${sessions.length}.`,
        startsAt: s.startsAt,
        endsAt: s.endsAt,
        remindAt: new Date(s.startsAt.getTime() - 15 * 60_000),
        documentId: exam.documentId,
        parentId: exam.id,
      })),
    );
  });
  return sessions.length;
}

export async function planStats(userId: string) {
  const db = await getDb();
  const weekAgo = new Date(Date.now() - 7 * 86400_000);
  const [r] = await db
    .select({
      done: sql<number>`count(*) filter (where ${schema.studyEvents.done})::int`,
      total: sql<number>`count(*)::int`,
    })
    .from(schema.studyEvents)
    .where(
      and(
        eq(schema.studyEvents.userId, userId),
        sql`${schema.studyEvents.type} in ('session','task')`,
        gte(schema.studyEvents.startsAt, weekAgo),
        lte(schema.studyEvents.startsAt, new Date()),
      ),
    );
  return r ?? { done: 0, total: 0 };
}
