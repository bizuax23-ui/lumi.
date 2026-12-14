/* Shared between the tutor chat (client) and the answer action (server). */
export type TutorQuizData = { question: string; options: string[]; correct: number; explanation?: string; concept?: string };

export function parseTutorQuiz(code: string): TutorQuizData | null {
  try {
    const q = JSON.parse(code) as TutorQuizData;
    if (typeof q.question !== "string" || !Array.isArray(q.options) || q.options.length < 2 || typeof q.correct !== "number") return null;
    if (q.correct < 0 || q.correct >= q.options.length) return null;
    return q;
  } catch {
    return null;
  }
}

/** Stable key for a quiz inside a message (so answers survive reloads). */
export function tutorQuizKey(question: string) {
  let h = 0;
  for (let i = 0; i < question.length; i++) h = (Math.imul(31, h) + question.charCodeAt(i)) | 0;
  return `q${(h >>> 0).toString(36)}`;
}

/** All ```quiz blocks in a tutor answer. */
export function extractTutorQuizzes(markdown: string): TutorQuizData[] {
  const out: TutorQuizData[] = [];
  for (const m of markdown.matchAll(/```quiz[^\n]*\n([\s\S]*?)```/g)) {
    const q = parseTutorQuiz(m[1].trim());
    if (q) out.push(q);
  }
  return out;
}
