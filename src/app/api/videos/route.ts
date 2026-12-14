import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, aiErrorResponse, jsonError } from "@/server/http";
import { generateVideoLesson } from "@/server/services/video";

export const maxDuration = 300;
const Body = z.object({ documentId: z.string().uuid().nullable().optional(), topic: z.string().trim().max(300).optional() });

export async function POST(req: Request) {
  const guard = await apiGuard({ bucket: "video-gen", max: 20, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.documentId && !parsed.data.topic)) return jsonError("Datos no válidos.");
  try {
    return NextResponse.json({ id: await generateVideoLesson(guard.user, parsed.data) });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
