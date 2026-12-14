import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, aiErrorResponse, jsonError, UUID_RE } from "@/server/http";
import { getOwnedQuiz, submitAttempt } from "@/server/services/quizzes";

export const maxDuration = 300;

const Body = z.object({
  startedAt: z.string().datetime(),
  answers: z
    .array(
      z.object({
        questionId: z.string().max(40),
        choice: z.number().int().nullable().optional(),
        bool: z.boolean().nullable().optional(),
        text: z.string().max(8000).optional(),
        hintsUsed: z.number().int().min(0).max(10).optional(),
      }),
    )
    .max(60),
});

/** Exam mode: grade the whole attempt and store it. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiGuard({ bucket: "quiz-submit", max: 60, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("No encontrado.", 404);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Respuestas no válidas.");
  const quiz = await getOwnedQuiz(guard.user.id, id);
  if (!quiz) return jsonError("No encontrado.", 404);
  try {
    const started = new Date(parsed.data.startedAt);
    const out = await submitAttempt(guard.user, quiz, parsed.data.answers, isNaN(started.getTime()) ? new Date() : started);
    return NextResponse.json(out);
  } catch (err) {
    return aiErrorResponse(err);
  }
}
