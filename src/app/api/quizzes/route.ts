import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, aiErrorResponse, jsonError } from "@/server/http";
import { generateQuiz } from "@/server/services/quizzes";
import { isSubject } from "@/lib/subjects";

export const maxDuration = 300;

const Body = z.object({
  documentId: z.string().uuid().nullable().optional(),
  topic: z.string().trim().max(300).optional(),
  subject: z.string().refine(isSubject).default("otros"),
  kind: z.enum(["exam", "practice", "exercises"]),
  count: z.number().int().min(3).max(30),
  types: z.array(z.enum(["mcq", "truefalse", "short", "essay", "problem"])).min(1),
  difficulty: z.number().int().min(1).max(5),
  timeLimitMin: z.number().int().min(5).max(180).nullable().optional(),
  focusWeak: z.boolean().optional(),
});

export async function POST(req: Request) {
  const guard = await apiGuard({ bucket: "quiz-gen", max: 40, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Configuración no válida.");
  if (!parsed.data.documentId && !parsed.data.topic) return jsonError("Elige unos apuntes o escribe un tema.");
  try {
    const id = await generateQuiz(guard.user, parsed.data);
    return NextResponse.json({ id });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
