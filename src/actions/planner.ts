"use server";
import { refresh } from "next/cache";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { generateExamPlan, getOwnedEvent } from "@/server/services/planner";
import { recordEvent } from "@/server/services/events";
import { checkText } from "@/server/moderation/text";

const EventInput = z.object({
  type: z.enum(["exam", "task", "session", "goal"]),
  title: z.string().trim().min(2, "Ponle un título.").max(120),
  subject: z.string().max(40).default(""),
  notes: z.string().max(2000).default(""),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date().nullable().optional(),
  allDay: z.boolean().default(false),
  remindMinutes: z.number().int().min(0).max(60 * 24 * 7).nullable().optional(),
  documentId: z.string().uuid().nullable().optional(),
  autoPlan: z.boolean().optional(),
});

export type EventInputType = z.input<typeof EventInput>;

export async function saveEventAction(input: EventInputType, id?: string) {
  const user = await requireUser();
  const parsed = EventInput.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const d = parsed.data;
  if (checkText(`${d.title} ${d.notes}`).block) return { error: "El texto contiene lenguaje no permitido." };
  if (d.endsAt && d.endsAt < d.startsAt) return { error: "La hora de fin es anterior a la de inicio." };
  const db = await getDb();
  const values = {
    type: d.type,
    title: d.title,
    subject: d.subject,
    notes: d.notes,
    startsAt: d.startsAt,
    endsAt: d.endsAt ?? null,
    allDay: d.allDay,
    remindAt: d.remindMinutes != null ? new Date(d.startsAt.getTime() - d.remindMinutes * 60_000) : null,
    documentId: d.documentId ?? null,
  };
  let row;
  if (id) {
    const existing = await getOwnedEvent(user.id, id);
    if (!existing) return { error: "No encontrado." };
    [row] = await db.update(schema.studyEvents).set(values).where(eq(schema.studyEvents.id, id)).returning();
  } else {
    [row] = await db.insert(schema.studyEvents).values({ ...values, userId: user.id }).returning();
  }
  let planned = 0;
  if (row.type === "exam" && d.autoPlan) planned = await generateExamPlan(user.id, row);
  refresh();
  return { ok: true as const, id: row.id, planned };
}

export async function generatePlanAction(examId: string) {
  const user = await requireUser();
  const exam = await getOwnedEvent(user.id, examId);
  if (!exam || exam.type !== "exam") return { error: "Examen no encontrado." };
  if (exam.startsAt.getTime() < Date.now()) return { error: "El examen ya ha pasado." };
  const planned = await generateExamPlan(user.id, exam);
  refresh();
  return { ok: true as const, planned };
}

export async function toggleEventDoneAction(id: string) {
  const user = await requireUser();
  const e = await getOwnedEvent(user.id, id);
  if (!e) return { error: "No encontrado." };
  const db = await getDb();
  await db.update(schema.studyEvents).set({ done: !e.done }).where(eq(schema.studyEvents.id, id));
  if (!e.done && e.type === "session") await recordEvent(user.id, "study_session", { subject: e.subject, detail: { eventId: e.id } });
  refresh();
  return { ok: true as const, done: !e.done };
}

export async function deleteEventAction(id: string, withSessions = true) {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(schema.studyEvents).where(and(eq(schema.studyEvents.id, id), eq(schema.studyEvents.userId, user.id)));
  if (withSessions)
    await db
      .delete(schema.studyEvents)
      .where(and(eq(schema.studyEvents.parentId, id), eq(schema.studyEvents.userId, user.id), eq(schema.studyEvents.done, false)));
  refresh();
  return { ok: true as const };
}
