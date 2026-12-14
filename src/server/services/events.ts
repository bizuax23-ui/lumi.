import "server-only";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb, schema } from "@/server/db";

export const APP_TZ = process.env.APP_TIMEZONE || "Europe/Madrid";

export type EventType =
  | "quiz_answer"
  | "flashcard_review"
  | "exercise"
  | "exam"
  | "tutor_message"
  | "document_upload"
  | "material_generated"
  | "audio_listen"
  | "video_watch"
  | "study_session"
  | "publish";

const XP: Partial<Record<EventType, number>> = {
  quiz_answer: 5,
  flashcard_review: 2,
  exercise: 10,
  exam: 30,
  tutor_message: 2,
  document_upload: 15,
  audio_listen: 10,
  video_watch: 10,
  study_session: 20,
  publish: 25,
};

export async function recordEvent(
  userId: string,
  type: EventType,
  data: { conceptKey?: string | null; subject?: string; correct?: boolean | null; detail?: Record<string, unknown>; xp?: number } = {},
) {
  const db = await getDb();
  const xp = data.xp ?? XP[type] ?? 0;
  await db.insert(schema.learningEvents).values({
    userId,
    type,
    conceptKey: data.conceptKey ?? null,
    subject: data.subject ?? "",
    correct: data.correct ?? null,
    xp,
    detail: data.detail ?? {},
  });
  if (xp > 0) {
    await db
      .update(schema.users)
      .set({ xp: sql`${schema.users.xp} + ${xp}` })
      .where(eq(schema.users.id, userId));
  }
}

function dayKey(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

/** Consecutive days (ending today or yesterday) with at least one learning event. */
export async function getStreak(userId: string): Promise<{ current: number; activeToday: boolean; days: string[] }> {
  const db = await getDb();
  const since = new Date(Date.now() - 400 * 86400_000);
  const rows = await db
    .selectDistinct({ day: sql<string>`to_char(${schema.learningEvents.createdAt} AT TIME ZONE ${APP_TZ}, 'YYYY-MM-DD')` })
    .from(schema.learningEvents)
    .where(and(eq(schema.learningEvents.userId, userId), gte(schema.learningEvents.createdAt, since)));
  const days = new Set(rows.map((r) => r.day));
  const today = dayKey(new Date());
  const activeToday = days.has(today);
  let current = 0;
  const cursor = new Date();
  if (!activeToday) cursor.setTime(cursor.getTime() - 86400_000);
  while (days.has(dayKey(cursor))) {
    current++;
    cursor.setTime(cursor.getTime() - 86400_000);
  }
  return { current, activeToday, days: [...days].sort() };
}

/** Minutes of activity today, estimated from events (used for the daily goal ring). */
export async function getTodayActivity(userId: string) {
  const db = await getDb();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const rows = await db
    .select({ type: schema.learningEvents.type, n: sql<number>`count(*)::int`, xp: sql<number>`coalesce(sum(${schema.learningEvents.xp}),0)::int` })
    .from(schema.learningEvents)
    .where(and(eq(schema.learningEvents.userId, userId), gte(schema.learningEvents.createdAt, start)))
    .groupBy(schema.learningEvents.type);
  const weights: Record<string, number> = {
    quiz_answer: 1,
    flashcard_review: 0.4,
    exercise: 3,
    exam: 12,
    tutor_message: 1.5,
    audio_listen: 8,
    video_watch: 6,
    study_session: 25,
    document_upload: 2,
  };
  let minutes = 0;
  let xp = 0;
  for (const r of rows) {
    minutes += (weights[r.type] ?? 0.5) * r.n;
    xp += r.xp;
  }
  return { minutes: Math.round(minutes), xp };
}

export async function recentEvents(userId: string, limit = 12) {
  const db = await getDb();
  return db
    .select()
    .from(schema.learningEvents)
    .where(eq(schema.learningEvents.userId, userId))
    .orderBy(desc(schema.learningEvents.createdAt))
    .limit(limit);
}
