import "server-only";
import { and, eq, gte, isNull, lte, sql } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { env } from "@/server/env";
import { sendPush } from "@/server/push";
import { sendEmail } from "@/server/email";
import { totalDue } from "@/server/services/flashcards";
import { APP_TZ, getStreak } from "@/server/services/events";

const TYPE_LABEL: Record<string, string> = { exam: "Examen", task: "Tarea", session: "Sesión de estudio", goal: "Meta" };

function localParts(d: Date) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hour12: false });
  const parts = Object.fromEntries(f.formatToParts(d).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
}

/**
 * Sends due reminders. Safe to call often and from several instances: each reminder is claimed with an
 * atomic UPDATE … RETURNING before it is sent, so it goes out once.
 */
export async function dispatchReminders(now = new Date()) {
  const db = await getDb();
  let planner = 0;
  let daily = 0;

  // 1) Planner reminders (exams, tasks, sessions, goals).
  const claimed = await db
    .update(schema.studyEvents)
    .set({ remindedAt: now })
    .where(
      and(
        isNull(schema.studyEvents.remindedAt),
        lte(schema.studyEvents.remindAt, now),
        eq(schema.studyEvents.done, false),
        gte(schema.studyEvents.startsAt, new Date(now.getTime() - 12 * 3600_000)),
      ),
    )
    .returning();
  for (const e of claimed) {
    const when = e.startsAt.toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: APP_TZ });
    const title = `${TYPE_LABEL[e.type] ?? "Recordatorio"}: ${e.title}`;
    const body = e.type === "exam" ? `Es el ${when}. ¡Tú puedes! Repasa tus puntos débiles con Lumi.` : `Empieza ${when}.`;
    const url = e.type === "session" && e.documentId ? `/tutor/nuevo?doc=${e.documentId}&mode=repaso` : "/planificador";
    await sendPush(e.userId, { title, body, url, tag: `event-${e.id}` });
    const [u] = await db.select({ email: schema.users.email, prefs: schema.users.prefs, name: schema.users.name }).from(schema.users).where(eq(schema.users.id, e.userId));
    if (u?.prefs.emailReminders) await sendEmail(u.email, title, [`Hola, ${u.name.split(" ")[0]}:`, `${title}. ${body}`], { label: "Abrir Lumi", url: env.appUrl + url });
    planner++;
  }

  // 2) Daily study reminder at the hour each user chose (only if they haven't studied today).
  const { day, hour } = localParts(now);
  const candidates = await db
    .select({ id: schema.users.id, email: schema.users.email, name: schema.users.name, prefs: schema.users.prefs })
    .from(schema.users)
    .where(
      and(
        sql`(${schema.users.prefs}->>'dailyReminder')::boolean is true`,
        sql`coalesce((${schema.users.prefs}->>'reminderHour')::int, 18) <= ${hour}`,
        sql`coalesce(${schema.users.prefs}->>'lastDailyReminder', '') <> ${day}`,
      ),
    )
    .limit(500);
  for (const u of candidates) {
    const [won] = await db
      .update(schema.users)
      .set({ prefs: sql`${schema.users.prefs} || ${JSON.stringify({ lastDailyReminder: day })}::jsonb` })
      .where(and(eq(schema.users.id, u.id), sql`coalesce(${schema.users.prefs}->>'lastDailyReminder', '') <> ${day}`))
      .returning({ id: schema.users.id });
    if (!won) continue;
    const [streak, due] = await Promise.all([getStreak(u.id), totalDue(u.id)]);
    if (streak.activeToday && due === 0) continue;
    const title = due > 0 ? `Tienes ${due} ${due === 1 ? "tarjeta" : "tarjetas"} para repasar` : "Tu momento de estudio";
    const body =
      streak.current > 0 && !streak.activeToday
        ? `Llevas ${streak.current} ${streak.current === 1 ? "día" : "días"} seguidos. ¡No pierdas la racha! Bastan 10 minutos.`
        : "Un repaso corto hoy vale más que una maratón la víspera del examen.";
    await sendPush(u.id, { title, body, url: due > 0 ? "/repaso/todo/estudiar" : "/inicio", tag: "daily" });
    if (u.prefs.emailReminders) await sendEmail(u.email, title, [`Hola, ${u.name.split(" ")[0]}:`, body], { label: "Estudiar ahora", url: env.appUrl + "/inicio" });
    daily++;
  }
  return { planner, daily };
}
