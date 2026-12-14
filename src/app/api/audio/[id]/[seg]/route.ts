import { eq } from "drizzle-orm";
import { apiGuard, jsonError } from "@/server/http";
import { getOwnedTrack } from "@/server/services/audio";
import { getStorage } from "@/server/storage";
import { synthesize } from "@/server/tts";
import { serverTtsConfigured } from "@/server/env";
import { getDb, schema } from "@/server/db";

export const maxDuration = 120;

/** MP3 for one segment: generated on first request with the server TTS, then cached in storage. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; seg: string }> }) {
  const guard = await apiGuard({ bucket: "tts", max: 600, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const { id, seg } = await params;
  const i = Number(seg);
  const track = await getOwnedTrack(guard.user.id, id);
  if (!track || !Number.isInteger(i) || i < 0 || i >= track.segments.length) return jsonError("No encontrado.", 404);
  if (!serverTtsConfigured()) return jsonError("Voz del servidor no configurada.", 503);
  const storage = getStorage();
  const key = `${track.userId}/audio/${track.id}/${i}.mp3`;
  let buf: Buffer | null = null;
  if (track.segments[i].audioKey) buf = await storage.get(key).catch(() => null);
  if (!buf) {
    try {
      buf = await synthesize(track.segments[i].text, track.segments[i].speaker);
    } catch (e) {
      return jsonError(e instanceof Error ? e.message : "Error de síntesis de voz.", 502);
    }
    await storage.put(key, buf, "audio/mpeg");
    const segments = track.segments.map((s, k) => (k === i ? { ...s, audioKey: key } : s));
    const db = await getDb();
    await db.update(schema.audioTracks).set({ segments }).where(eq(schema.audioTracks.id, track.id));
  }
  return new Response(new Uint8Array(buf), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "private, max-age=86400", "Content-Length": String(buf.length) },
  });
}
