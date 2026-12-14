"use server";
import { eq, and } from "drizzle-orm";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { recordEvent } from "@/server/services/events";

export async function markVideoProgressAction(id: string, scene: number, completed: boolean) {
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return;
  const db = await getDb();
  const [v] = await db
    .select({ completed: schema.videoLessons.completed, subject: schema.videoLessons.subject })
    .from(schema.videoLessons)
    .where(and(eq(schema.videoLessons.id, id), eq(schema.videoLessons.userId, user.id)))
    .limit(1);
  if (!v) return;
  await db
    .update(schema.videoLessons)
    .set({ progressScene: Math.max(0, Math.floor(scene)), completed: v.completed || completed })
    .where(eq(schema.videoLessons.id, id));
  if (completed && !v.completed) await recordEvent(user.id, "video_watch", { subject: v.subject, detail: { videoId: id } });
}
