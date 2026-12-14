import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, jsonError } from "@/server/http";
import { recommendVideos } from "@/server/services/video";
import { env } from "@/server/env";

export const maxDuration = 60;
const Body = z.object({ documentId: z.string().uuid().nullable().optional(), topic: z.string().trim().max(200).optional() });

export async function POST(req: Request) {
  const guard = await apiGuard({ bucket: "video-rec", max: 60, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  if (!env.youtubeApiKey) return jsonError("El recomendador de vídeos está pendiente de integración (falta YOUTUBE_API_KEY).", 503, { code: "unavailable" });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.documentId && !parsed.data.topic)) return jsonError("Datos no válidos.");
  try {
    return NextResponse.json(await recommendVideos(guard.user, parsed.data));
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "No se pudieron buscar vídeos.", 502);
  }
}
