import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { apiGuard, jsonError } from "@/server/http";
import { getOwnedTrack } from "@/server/services/audio";
import { recordEvent } from "@/server/services/events";
import { getDb, schema } from "@/server/db";

const Body = z.object({ segment: z.number().int().min(0), offset: z.number().min(0), completed: z.boolean().optional() });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiGuard();
  if (guard.error) return guard.error;
  const { id } = await params;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Datos no válidos.");
  const track = await getOwnedTrack(guard.user.id, id);
  if (!track) return jsonError("No encontrado.", 404);
  const db = await getDb();
  const completed = parsed.data.completed ?? false;
  await db
    .update(schema.audioTracks)
    .set({
      progressSegment: Math.min(parsed.data.segment, Math.max(0, track.segments.length - 1)),
      progressOffset: parsed.data.offset,
      completed: track.completed || completed,
      updatedAt: new Date(),
    })
    .where(eq(schema.audioTracks.id, id));
  if (completed && !track.completed) await recordEvent(guard.user.id, "audio_listen", { detail: { trackId: id } });
  return NextResponse.json({ ok: true });
}
