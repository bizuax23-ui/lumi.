/* Shared types (client + server). */

export type UserPrefs = {
  theme?: "light" | "dark" | "system";
  explanationStyle?: "equilibrado" | "visual" | "ejemplos" | "pasos";
  voiceRate?: number;
  voiceName?: string;
  readableFont?: boolean;
  notifications?: boolean;
  /** Daily push/email nudge at `reminderHour` (local time) when there is pending review. */
  dailyReminder?: boolean;
  reminderHour?: number;
  emailReminders?: boolean;
  /** Server-managed: last day (YYYY-MM-DD) the daily reminder was sent. */
  lastDailyReminder?: string;
};

export type MaterialKind =
  | "analysis" // local engine (no AI)
  | "summary"
  | "sections"
  | "concepts"
  | "examples"
  | "outline"
  | "questions"
  | "flashcards"
  | "exam"
  | "study_guide";

export type QuestionType = "mcq" | "truefalse" | "short" | "essay" | "problem";

export type QuizQuestion = {
  id: string;
  type: QuestionType;
  prompt: string;
  options?: string[];
  correctIndex?: number;
  correctBool?: boolean;
  answer?: string;
  rubric?: string;
  explanation: string;
  hints?: string[];
  steps?: string[];
  concept: string;
  skill?: string;
  points: number;
  difficulty: number;
  page?: number | null;
};

export type QuizAnswer = {
  questionId: string;
  choice?: number | null; // mcq
  bool?: boolean | null; // truefalse
  text?: string; // short / essay / problem
  hintsUsed?: number;
  selfScore?: number; // self-assessment (0..1) when open answers can't be auto-graded
};

export type QuizResult = {
  questionId: string;
  correct: boolean | null;
  score: number;
  maxScore: number;
  feedback: string;
  misconception?: { skill: string; description: string } | null;
  gradedBy: "auto" | "ai" | "self" | "pending";
};

export type AudioSegment = {
  speaker: "A" | "B";
  title?: string;
  text: string;
  audioKey?: string | null;
  durationSec?: number;
};

export type SceneLayout =
  | "title"
  | "bullets"
  | "definition"
  | "example"
  | "steps"
  | "comparison"
  | "diagram"
  | "formula"
  | "quiz"
  | "summary";

export type VideoScene = {
  id: string;
  layout: SceneLayout;
  heading: string;
  narration: string;
  emoji?: string;
  body?: string;
  bullets?: string[];
  formula?: string;
  items?: { label: string; detail: string }[];
  left?: { title: string; points: string[] };
  right?: { title: string; points: string[] };
  question?: { prompt: string; options: string[]; correctIndex: number };
  audioKey?: string | null;
  durationSec?: number;
};

export type Misconception = {
  skill: string;
  description: string;
  count: number;
  lastSeen: string;
  resolved?: boolean;
};

export type MessageAttachment = {
  kind: "image";
  key: string;
  mime: string;
  name?: string;
};

export type MessageMeta = {
  mode?: string;
  engine?: string;
  error?: string;
  stopReason?: string | null;
  quizAnswered?: Record<string, { choice: number; correct: boolean }>;
};

export type VideoRecommendation = {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number;
  description: string;
  thumbnail: string;
  url: string;
  reason: string;
  score: number;
  publishedAt: string;
};

export type TutorMode =
  | "explicacion"
  | "cero"
  | "pasos"
  | "ejemplos"
  | "visual"
  | "examen"
  | "tutor"
  | "repaso";

export type OutlineNode = { label: string; note?: string; page?: number | null; children?: OutlineNode[] };
