import { NextResponse } from "next/server";
import { z } from "zod";
import { apiGuard, aiErrorResponse, jsonError, UUID_RE } from "@/server/http";
import { getOwnedQuiz, gradeAnswers, recordResults } from "@/server/services/quizzes";
import { recordEvent } from "@/server/services/events";

export const maxDuration = 120;

const Answer = z.object({
  questionId: z.string().max(40),
  choice: z.number().int().nullable().optional(),
  bool: z.boolean().nullable().optional(),
  text: z.string().max(8000).optional(),
  hintsUsed: z.number().int().min(0).max(10).optional(),
});

/** Practice mode: check one answer immediately (feedback + mastery update). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiGuard({ bucket: "quiz-check", max: 400, windowMs: 60 * 60 * 1000 });
  if (guard.error) return guard.error;
  const { id } = await params;
  if (!UUID_RE.test(id)) return jsonError("No encontrado.", 404);
  const parsed = Answer.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return jsonError("Respuesta no válida.");
  const quiz = await getOwnedQuiz(guard.user.id, id);
  if (!quiz) return jsonError("No encontrado.", 404);
  const q = quiz.questions.find((x) => x.id === parsed.data.questionId);
  if (!q) return jsonError("Pregunta no encontrada.", 404);
  try {
    const single = { ...quiz, questions: [q] };
    const [result] = await gradeAnswers(guard.user, single, [parsed.data]);
    await recordResults(guard.user, single, [result]);
    await recordEvent(guard.user.id, "quiz_answer", { subject: quiz.subject, correct: result.correct, detail: { quizId: quiz.id } });
    return NextResponse.json({ result });
  } catch (err) {
    return aiErrorResponse(err);
  }
}
