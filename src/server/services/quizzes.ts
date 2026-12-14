import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import type { QuizRow } from "@/server/db/schema";
import { getAI, requireAI } from "@/server/ai";
import { PEDAGOGY, GROUNDING, learnerProfile, documentBlock } from "@/server/ai/prompts";
import type { SessionUser } from "@/server/auth/session";
import { documentContextFor, getAnalysis, getReadableDocument } from "./documents";
import { updateMastery, weakConcepts } from "./mastery";
import { recordEvent } from "./events";
import { normalizeText } from "@/lib/utils";
import type { QuizAnswer, QuizQuestion, QuizResult, QuestionType } from "@/lib/types";

export type QuizConfig = {
  documentId?: string | null;
  topic?: string;
  subject: string;
  kind: "exam" | "practice" | "exercises";
  count: number;
  types: QuestionType[];
  difficulty: number; // 1..5
  timeLimitMin?: number | null;
  focusWeak?: boolean;
};

const GenSchema = z.object({
  title: z.string(),
  questions: z.array(
    z.object({
      type: z.enum(["mcq", "truefalse", "short", "essay", "problem"]),
      prompt: z.string().describe("Enunciado. Markdown y LaTeX permitidos."),
      options: z.array(z.string()).describe("4 opciones si es mcq; vacío en otro caso"),
      correctIndex: z.number().int().nullable().describe("Índice (0-3) de la opción correcta si es mcq"),
      correctBool: z.boolean().nullable().describe("Solución si es truefalse"),
      answer: z.string().nullable().describe("Respuesta modelo (short/essay/problem)"),
      rubric: z.string().nullable().describe("Criterios de corrección para essay/problem"),
      explanation: z.string().describe("Por qué la respuesta correcta es correcta y por qué fallan las otras opciones"),
      hints: z.array(z.string()).describe("2-3 pistas graduadas, de más sutil a más directa"),
      steps: z.array(z.string()).describe("Pasos de la solución (problemas); vacío si no aplica"),
      concept: z.string().describe("Concepto que evalúa (nombre corto y estable)"),
      skill: z.string().nullable().describe("Habilidad concreta, p. ej. 'despejar x', 'identificar el sujeto'"),
      difficulty: z.number().int().describe("1 (muy fácil) a 5 (muy difícil)"),
      page: z.number().int().nullable(),
    }),
  ),
});

const TYPE_NAMES: Record<QuestionType, string> = {
  mcq: "tipo test (4 opciones, una correcta, distractores plausibles basados en errores típicos)",
  truefalse: "verdadero/falso",
  short: "respuesta corta (una palabra, número o frase breve)",
  essay: "desarrollo",
  problem: "problema/ejercicio práctico con solución paso a paso",
};

const POINTS: Record<QuestionType, number> = { mcq: 1, truefalse: 1, short: 1, essay: 3, problem: 3 };

/**
 * Adaptive difficulty: with ≥ 8 recent answers in the subject, ≥ 80 % accuracy raises the level one
 * step and < 50 % lowers it one step (desirable difficulty: challenging but achievable).
 */
export function adaptDifficulty(requested: number, recent: { answered: number; correct: number }) {
  if (recent.answered < 8) return requested;
  const acc = recent.correct / recent.answered;
  if (acc >= 0.8) return Math.min(5, requested + 1);
  if (acc < 0.5) return Math.max(1, requested - 1);
  return requested;
}

async function recentAccuracy(userId: string, subject: string) {
  const db = await getDb();
  const rows = await db
    .select({ correct: schema.learningEvents.correct })
    .from(schema.learningEvents)
    .where(and(eq(schema.learningEvents.userId, userId), eq(schema.learningEvents.subject, subject), sql`${schema.learningEvents.correct} is not null`))
    .orderBy(desc(schema.learningEvents.createdAt))
    .limit(30);
  return { answered: rows.length, correct: rows.filter((r) => r.correct).length };
}

export async function generateQuiz(user: SessionUser, cfg: QuizConfig): Promise<string> {
  const db = await getDb();
  const doc = cfg.documentId ? await getReadableDocument(cfg.documentId, user.id) : null;
  if (cfg.documentId && !doc) throw new Error("Documento no encontrado.");
  const subject = doc?.subject ?? cfg.subject;
  const ai = getAI();

  let questions: QuizQuestion[];
  let title: string;
  let source: "ai" | "local";

  if (cfg.focusWeak) cfg = { ...cfg, difficulty: adaptDifficulty(cfg.difficulty, await recentAccuracy(user.id, subject)) };

  if (ai) {
    const weak = cfg.focusWeak ? await weakConcepts(user.id, 8, subject) : [];
    const ctx = doc ? await documentContextFor(doc, `${doc.title} ${cfg.topic ?? ""}`, 120_000) : null;
    const kindText =
      cfg.kind === "exercises"
        ? `una serie de ejercicios de dificultad PROGRESIVA (de ${Math.max(1, cfg.difficulty - 1)} a ${Math.min(5, cfg.difficulty + 1)}), cada uno con pistas graduadas y solución explicada paso a paso`
        : cfg.kind === "exam"
          ? `un examen de práctica realista de dificultad ${cfg.difficulty}/5, como el que pondría un profesor`
          : `una práctica de dificultad ${cfg.difficulty}/5 para aprender, con explicaciones muy claras`;
    const prompt = [
      learnerProfile(user),
      ctx && doc ? documentBlock(doc, ctx.text, ctx.mode) : `Tema: ${cfg.topic} (asignatura: ${subject}). No hay apuntes: usa contenidos estándar del nivel del estudiante.`,
      weak.length
        ? `Conceptos que este estudiante aún no domina (dales prioridad): ${weak.map((w) => `${w.label} (dominio ${Math.round(w.pKnown * 100)}%${w.misconceptions.filter((m) => !m.resolved).length ? `; errores: ${w.misconceptions.filter((m) => !m.resolved).map((m) => m.description).join("; ")}` : ""})`).join(" | ")}`
        : "",
      `Tarea: crea ${kindText}. Exactamente ${cfg.count} preguntas. Tipos permitidos: ${cfg.types.map((t) => TYPE_NAMES[t]).join("; ")}. Reparte los tipos de forma equilibrada.`,
      doc ? "Basa las preguntas en los apuntes y respeta su terminología. Indica la página." : "",
      "Las explicaciones deben enseñar: por qué es correcta la respuesta y qué error de razonamiento lleva a cada respuesta incorrecta.",
    ]
      .filter(Boolean)
      .join("\n\n");
    const out = await ai.json({
      system: `${PEDAGOGY}\n\n${GROUNDING}\n\nAhora eres un profesor que diseña evaluaciones formativas de calidad. Responde solo con el JSON pedido.`,
      prompt,
      schema: GenSchema,
      maxTokens: 16000,
      effort: "medium",
    });
    title = out.title;
    source = "ai";
    questions = out.questions
      .filter((q) => cfg.types.includes(q.type))
      .map((q) => ({
        id: randomUUID().slice(0, 8),
        type: q.type,
        prompt: q.prompt,
        options: q.type === "mcq" ? q.options.slice(0, 6) : undefined,
        correctIndex: q.type === "mcq" ? (q.correctIndex ?? 0) : undefined,
        correctBool: q.type === "truefalse" ? (q.correctBool ?? true) : undefined,
        answer: q.answer ?? undefined,
        rubric: q.rubric ?? undefined,
        explanation: q.explanation,
        hints: q.hints,
        steps: q.steps,
        concept: q.concept,
        skill: q.skill ?? undefined,
        points: POINTS[q.type],
        difficulty: Math.min(5, Math.max(1, q.difficulty)),
        page: q.page,
      }));
  } else {
    if (!doc) throw new Error("Sin IA configurada solo se pueden crear tests a partir de tus apuntes (análisis local).");
    const local = await getAnalysis(doc.id);
    questions = local ? localQuestions(local, cfg.count) : [];
    if (questions.length < 2)
      throw new Error("Tus apuntes no tienen suficientes definiciones claras para crear un test sin IA. Con la IA configurada se pueden crear de cualquier contenido.");
    title = `Test de ${doc.title}`;
    source = "local";
  }
  if (!questions.length) throw new Error("No se pudieron generar preguntas.");

  const [row] = await db
    .insert(schema.quizzes)
    .values({
      ownerId: user.id,
      title: title.slice(0, 160),
      subject,
      topic: cfg.topic ?? doc?.title ?? "",
      documentId: doc?.id ?? null,
      kind: cfg.kind,
      difficulty: cfg.difficulty,
      timeLimitSec: cfg.kind === "exam" && cfg.timeLimitMin ? cfg.timeLimitMin * 60 : null,
      questions,
      source,
    })
    .returning({ id: schema.quizzes.id });
  return row.id;
}

/** Deterministic questions from the local analysis (definitions & cloze). */
export function localQuestions(local: { definitions: { term: string; definition: string; page: number }[]; flashcards: { front: string; back: string; page: number; concept: string }[]; keywords: { term: string }[] }, count: number): QuizQuestion[] {
  const defs = local.definitions.filter((d) => d.definition.length > 15);
  const terms = [...new Set([...defs.map((d) => d.term), ...local.keywords.map((k) => k.term)])];
  const out: QuizQuestion[] = [];
  const shuffle = <T,>(a: T[]) => a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
  for (const d of shuffle(defs)) {
    const distractors = shuffle(terms.filter((t) => normalizeText(t) !== normalizeText(d.term))).slice(0, 3);
    if (distractors.length < 2) break;
    const options = shuffle([d.term, ...distractors]);
    out.push({
      id: randomUUID().slice(0, 8),
      type: "mcq",
      prompt: `¿A qué concepto corresponde esta definición?\n\n> ${d.definition}`,
      options,
      correctIndex: options.indexOf(d.term),
      explanation: `Según tus apuntes (p. ${d.page}): **${d.term}** — ${d.definition}`,
      concept: d.term,
      points: 1,
      difficulty: 2,
      page: d.page,
    });
    if (out.length >= Math.ceil(count * 0.6)) break;
  }
  // True/false: real definition vs. swapped term.
  for (const d of shuffle(defs).slice(0, Math.max(1, Math.floor(count * 0.2)))) {
    const other = terms.find((t) => normalizeText(t) !== normalizeText(d.term));
    const truthful = Math.random() > 0.5 || !other;
    out.push({
      id: randomUUID().slice(0, 8),
      type: "truefalse",
      prompt: `Verdadero o falso: **${truthful ? d.term : other}** se define como «${d.definition}».`,
      correctBool: truthful,
      explanation: `En tus apuntes (p. ${d.page}) esa definición corresponde a **${d.term}**.`,
      concept: d.term,
      points: 1,
      difficulty: 2,
      page: d.page,
    });
  }
  for (const c of shuffle(local.flashcards.filter((f) => f.front.includes("____")))) {
    if (out.length >= count) break;
    out.push({
      id: randomUUID().slice(0, 8),
      type: "short",
      prompt: `Completa: ${c.front}`,
      answer: c.back,
      explanation: `La palabra que falta es **${c.back}** (p. ${c.page}).`,
      concept: c.concept,
      points: 1,
      difficulty: 3,
      page: c.page,
    });
  }
  return shuffle(out).slice(0, count);
}

export async function getOwnedQuiz(userId: string, quizId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(quizId)) return null;
  const db = await getDb();
  const [q] = await db
    .select()
    .from(schema.quizzes)
    .where(and(eq(schema.quizzes.id, quizId), eq(schema.quizzes.ownerId, userId)))
    .limit(1);
  return q ?? null;
}

export async function listQuizzes(userId: string, opts: { documentId?: string; limit?: number } = {}) {
  const db = await getDb();
  return db
    .select()
    .from(schema.quizzes)
    .where(and(eq(schema.quizzes.ownerId, userId), opts.documentId ? eq(schema.quizzes.documentId, opts.documentId) : undefined))
    .orderBy(desc(schema.quizzes.createdAt))
    .limit(opts.limit ?? 30);
}

export async function lastAttempts(userId: string, quizIds: string[]) {
  if (!quizIds.length) return new Map<string, { score: number; maxScore: number }>();
  const db = await getDb();
  const rows = await db
    .select({ quizId: schema.quizAttempts.quizId, score: schema.quizAttempts.score, maxScore: schema.quizAttempts.maxScore, at: schema.quizAttempts.startedAt })
    .from(schema.quizAttempts)
    .where(and(eq(schema.quizAttempts.userId, userId), eq(schema.quizAttempts.status, "graded")))
    .orderBy(desc(schema.quizAttempts.startedAt))
    .limit(300);
  const m = new Map<string, { score: number; maxScore: number }>();
  for (const r of rows) if (quizIds.includes(r.quizId) && !m.has(r.quizId)) m.set(r.quizId, { score: r.score, maxScore: r.maxScore });
  return m;
}

/* ── Grading ─────────────────────────────────────────────────────────────── */

function lev(a: string, b: string) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...new Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

function shortMatches(given: string, expected: string) {
  const g = normalizeText(given).replace(/[^\p{L}\p{N} ]/gu, "").trim();
  const e = normalizeText(expected).replace(/[^\p{L}\p{N} ]/gu, "").trim();
  if (!g || !e) return false;
  if (g === e) return true;
  if (e.length <= 40 && lev(g, e) <= Math.max(1, Math.floor(e.length / 8))) return true;
  return false;
}

const GradeSchema = z.object({
  results: z.array(
    z.object({
      questionId: z.string(),
      fraction: z.number().describe("Puntuación entre 0 y 1"),
      feedback: z.string().describe("Corrección cercana: qué está bien, qué falla exactamente y por qué, y cómo corregirlo"),
      misconception: z
        .object({ skill: z.string().describe("Habilidad o paso concreto que falla"), description: z.string() })
        .nullable()
        .describe("El error de razonamiento detectado, o null si no hay"),
    }),
  ),
});

/** Grade answers: objective types automatically; open answers with AI (or self-assessment without AI). */
export async function gradeAnswers(user: SessionUser, quiz: QuizRow, answers: QuizAnswer[]): Promise<QuizResult[]> {
  const byId = new Map(answers.map((a) => [a.questionId, a]));
  const results: QuizResult[] = [];
  const openForAI: { q: QuizQuestion; a: QuizAnswer }[] = [];
  for (const q of quiz.questions) {
    const a = byId.get(q.id);
    const empty = !a || (a.choice == null && a.bool == null && !(a.text ?? "").trim());
    if (empty) {
      results.push({ questionId: q.id, correct: false, score: 0, maxScore: q.points, feedback: "Sin responder.", gradedBy: "auto" });
      continue;
    }
    if (q.type === "mcq") {
      const ok = a!.choice === q.correctIndex;
      results.push({ questionId: q.id, correct: ok, score: ok ? q.points : 0, maxScore: q.points, feedback: q.explanation, gradedBy: "auto" });
    } else if (q.type === "truefalse") {
      const ok = a!.bool === q.correctBool;
      results.push({ questionId: q.id, correct: ok, score: ok ? q.points : 0, maxScore: q.points, feedback: q.explanation, gradedBy: "auto" });
    } else if (q.type === "short" && q.answer && shortMatches(a!.text ?? "", q.answer)) {
      results.push({ questionId: q.id, correct: true, score: q.points, maxScore: q.points, feedback: q.explanation, gradedBy: "auto" });
    } else {
      openForAI.push({ q, a: a! });
    }
  }

  if (openForAI.length) {
    const ai = getAI();
    if (ai) {
      const prompt = [
        learnerProfile(user),
        "Corrige estas respuestas del estudiante. Sé justo y concreto. Si es un problema, identifica el paso exacto donde se equivoca y el error de razonamiento. Si la respuesta es correcta pero incompleta, da puntuación parcial.",
        ...openForAI.map(
          ({ q, a }) =>
            `<pregunta id="${q.id}" tipo="${q.type}" concepto="${q.concept}">\nEnunciado: ${q.prompt}\nRespuesta modelo: ${q.answer ?? "(no hay)"}\nCriterios: ${q.rubric ?? "(los habituales)"}\nRespuesta del estudiante: ${a.text}\n</pregunta>`,
        ),
      ].join("\n\n");
      const out = await ai.json({ system: `${PEDAGOGY}\n\nAhora corriges ejercicios con rigor y empatía. Responde solo con el JSON pedido.`, prompt, schema: GradeSchema, maxTokens: 6000, effort: "medium" });
      for (const { q } of openForAI) {
        const r = out.results.find((x) => x.questionId === q.id);
        const fraction = Math.min(1, Math.max(0, r?.fraction ?? 0));
        results.push({
          questionId: q.id,
          correct: fraction >= 0.7,
          score: Math.round(fraction * q.points * 10) / 10,
          maxScore: q.points,
          feedback: r?.feedback ?? q.explanation,
          misconception: r?.misconception ? { skill: r.misconception.skill, description: r.misconception.description } : undefined,
          gradedBy: "ai",
        });
      }
    } else {
      for (const { q } of openForAI)
        results.push({
          questionId: q.id,
          correct: false,
          score: 0,
          maxScore: q.points,
          feedback: "Compara tu respuesta con la respuesta modelo y autoevalúate (la corrección automática de respuestas abiertas necesita IA).",
          gradedBy: "self",
        });
    }
  }
  const order = new Map(quiz.questions.map((q, i) => [q.id, i]));
  return results.sort((x, y) => (order.get(x.questionId) ?? 0) - (order.get(y.questionId) ?? 0));
}

export async function recordResults(user: SessionUser, quiz: QuizRow, results: QuizResult[]) {
  for (const r of results) {
    if (r.gradedBy === "self" || r.gradedBy === "pending") continue;
    const q = quiz.questions.find((x) => x.id === r.questionId);
    if (!q) continue;
    await updateMastery(user.id, {
      label: q.concept,
      subject: quiz.subject,
      correct: r.correct === true,
      documentId: quiz.documentId,
      open: q.type !== "mcq" && q.type !== "truefalse",
      misconception: r.misconception ?? null,
    });
  }
}

export async function submitAttempt(user: SessionUser, quiz: QuizRow, answers: QuizAnswer[], startedAt: Date) {
  const results = await gradeAnswers(user, quiz, answers);
  await recordResults(user, quiz, results);
  const score = results.reduce((a, r) => a + r.score, 0);
  const maxScore = results.reduce((a, r) => a + r.maxScore, 0);
  const db = await getDb();
  const [att] = await db
    .insert(schema.quizAttempts)
    .values({ quizId: quiz.id, userId: user.id, answers, results, score, maxScore, status: "graded", startedAt, finishedAt: new Date() })
    .returning({ id: schema.quizAttempts.id });
  await recordEvent(user.id, quiz.kind === "exam" ? "exam" : "exercise", {
    subject: quiz.subject,
    correct: maxScore > 0 ? score / maxScore >= 0.5 : null,
    detail: { quizId: quiz.id, score, maxScore },
  });
  return { attemptId: att.id, results, score, maxScore };
}

export async function getAttempt(userId: string, attemptId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(attemptId)) return null;
  const db = await getDb();
  const [a] = await db
    .select()
    .from(schema.quizAttempts)
    .where(and(eq(schema.quizAttempts.id, attemptId), eq(schema.quizAttempts.userId, userId)))
    .limit(1);
  return a ?? null;
}

export { requireAI };
