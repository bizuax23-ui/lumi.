import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, aiErrorResponse, jsonError } from "@/server/http";
import { createLocalReading, generateAudio } from "@/server/services/audio";

export const maxDuration = 300;

const Body = z.object({
  documentId: z.string().uuid().nullable().optional(),
  topic: z.string().trim().max(300).optional(),
  style: z.enum(["clase", "podcast", "resumen", "local"]),
});

export async function POST(req: Request) {
  const guard = await apiGuard({ bucket: "audio-gen", max: 30, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success || (!parsed.data.documentId && !parsed.data.topic)) return jsonError("Datos no válidos.");
  try {
    const id =
      parsed.data.style === "local"
        ? await createLocalReading(guard.user, parsed.data.documentId!)
        : await generateAudio(guard.user, { ...parsed.data, style: parsed.data.style });
    return NextResponse.json({ id });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
