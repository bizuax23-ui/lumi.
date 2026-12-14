import { eq } from "drizzle-orm";
import { apiGuard, jsonError } from "@/server/http";
import { getOwnedVideo } from "@/server/services/video";
import { getStorage } from "@/server/storage";
import { synthesize } from "@/server/tts";
import { serverTtsConfigured } from "@/server/env";
import { getDb, schema } from "@/server/db";

export const maxDuration = 120;

/** Narration MP3 for one scene (server TTS, cached in storage). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; scene: string }> }) {
  const guard = await apiGuard({ bucket: "tts", max: 600, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const { id, scene } = await params;
  const i = Number(scene);
  const video = await getOwnedVideo(guard.user.id, id);
  if (!video || !Number.isInteger(i) || i < 0 || i >= video.scenes.length) return jsonError("No encontrado.", 404);
  if (!serverTtsConfigured()) return jsonError("Voz del servidor no configurada.", 503);
  const storage = getStorage();
  const key = `${video.userId}/video/${video.id}/${i}.mp3`;
  let buf = video.scenes[i].audioKey ? await storage.get(key).catch(() => null) : null;
  if (!buf) {
    try {
      buf = await synthesize(video.scenes[i].narration, "A");
    } catch (e) {
      return jsonError(e instanceof Error ? e.message : "Error de voz.", 502);
    }
    await storage.put(key, buf, "audio/mpeg");
    const db = await getDb();
    await db
      .update(schema.videoLessons)
      .set({ scenes: video.scenes.map((s, k) => (k === i ? { ...s, audioKey: key } : s)) })
      .where(eq(schema.videoLessons.id, video.id));
  }
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400" } });
}
