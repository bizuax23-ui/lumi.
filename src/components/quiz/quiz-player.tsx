"use client";
import * as React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { Check, X, Lightbulb, ArrowRight, Timer, Flag, Loader2, RotateCcw, MessageCircleQuestion, Trophy, ListChecks, ChevronLeft } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonClasses } from "@/components/ui/button";
import { Badge, ProgressBar, Textarea, Input, Notice } from "@/components/ui/primitives";
import { Markdown } from "@/components/ui/markdown";
import { Mascot } from "@/components/brand/logo";
import { cn, formatDuration } from "@/lib/utils";
import type { QuizAnswer, QuizQuestion, QuizResult } from "@/lib/types";

type Quiz = {
  id: string;
  title: string;
  kind: "exam" | "practice" | "exercises";
  timeLimitSec: number | null;
  questions: QuizQuestion[];
  documentId: string | null;
  source: string;
};

const TYPE_LABEL: Record<string, string> = { mcq: "Test", truefalse: "Verdadero / falso", short: "Respuesta corta", essay: "Desarrollo", problem: "Problema" };
const LETTERS = ["A", "B", "C", "D", "E", "F"];

function AnswerInput({
  q,
  value,
  onChange,
  disabled,
  result,
}: {
  q: QuizQuestion;
  value: QuizAnswer;
  onChange: (a: QuizAnswer) => void;
  disabled?: boolean;
  result?: QuizResult | null;
}) {
  if (q.type === "mcq")
    return (
      <div className="grid gap-2">
        {(q.options ?? []).map((opt, i) => {
          const chosen = value.choice === i;
          const isRight = result && i === q.correctIndex;
          const isWrong = result && chosen && i !== q.correctIndex;
          return (
            <button
              key={i}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...value, choice: i })}
              className={cn(
                "flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-all",
                !result && chosen && "border-brand-500 bg-brand-50 dark:bg-brand-500/10",
                !result && !chosen && "border-line bg-surface hover:border-line-strong hover:bg-surface-2",
                isRight && "border-mint-500 bg-mint-100/70 dark:bg-mint-500/15",
                isWrong && "border-coral-500 bg-coral-100/70 dark:bg-coral-500/15",
                result && !isRight && !isWrong && "border-line opacity-60",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-xl text-sm font-bold",
                  chosen && !result ? "bg-brand-600 text-white" : "bg-surface-2 text-fg-muted",
                  isRight && "bg-mint-500 text-white",
                  isWrong && "bg-coral-500 text-white",
                )}
              >
                {isRight ? <Check className="size-4" /> : isWrong ? <X className="size-4" /> : LETTERS[i]}
              </span>
              <Markdown compact className="flex-1 [&_p]:my-0">
                {opt}
              </Markdown>
            </button>
          );
        })}
      </div>
    );
  if (q.type === "truefalse")
    return (
      <div className="grid grid-cols-2 gap-3">
        {[true, false].map((b) => {
          const chosen = value.bool === b;
          const isRight = result && b === q.correctBool;
          const isWrong = result && chosen && b !== q.correctBool;
          return (
            <button
              key={String(b)}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...value, bool: b })}
              className={cn(
                "rounded-2xl border-2 py-4 text-lg font-bold transition-all",
                !result && chosen && "border-brand-500 bg-brand-50 dark:bg-brand-500/10",
                !result && !chosen && "border-line bg-surface hover:bg-surface-2",
                isRight && "border-mint-500 bg-mint-100/70 dark:bg-mint-500/15",
                isWrong && "border-coral-500 bg-coral-100/70 dark:bg-coral-500/15",
              )}
            >
              {b ? "Verdadero" : "Falso"}
            </button>
          );
        })}
      </div>
    );
  if (q.type === "short")
    return (
      <Input
        value={value.text ?? ""}
        disabled={disabled}
        onChange={(e) => onChange({ ...value, text: e.target.value })}
        placeholder="Tu respuesta…"
        className="text-base"
      />
    );
  return (
    <Textarea
      value={value.text ?? ""}
      disabled={disabled}
      onChange={(e) => onChange({ ...value, text: e.target.value })}
      rows={q.type === "problem" ? 7 : 6}
      placeholder={q.type === "problem" ? "Escribe tu planteamiento y los pasos que sigues (así Lumi puede ver dónde está el fallo)…" : "Desarrolla tu respuesta…"}
      className="text-[0.95rem]"
    />
  );
}

function Feedback({ q, r, onSelfScore }: { q: QuizQuestion; r: QuizResult; onSelfScore?: (s: number) => void }) {
  const [selfScored, setSelfScored] = React.useState<number | null>(null);
  const good = r.correct === true;
  const partial = !good && r.score > 0;
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
      {r.gradedBy !== "self" ? (
        <div
          className={cn(
            "flex items-center gap-3 rounded-2xl px-4 py-3 font-bold",
            good ? "bg-mint-100 text-mint-600 dark:bg-mint-500/15 dark:text-mint-300" : partial ? "bg-sun-100 text-sun-600 dark:bg-sun-500/15 dark:text-sun-300" : "bg-coral-100 text-coral-600 dark:bg-coral-500/15 dark:text-coral-300",
          )}
        >
          {good ? <Check className="size-5" /> : <X className="size-5" />}
          {good ? "¡Correcto!" : partial ? `Parcialmente correcto (${r.score}/${r.maxScore})` : "No es correcto"}
          {r.gradedBy === "ai" && <span className="ml-auto text-xs font-semibold opacity-75">Corregido con IA</span>}
        </div>
      ) : (
        <Notice tone="pending" title="Autoevaluación">
          {r.feedback}
        </Notice>
      )}
      {r.gradedBy !== "self" && r.feedback && r.feedback !== q.explanation && <Markdown>{r.feedback}</Markdown>}
      {r.misconception && (
        <div className="rounded-2xl border border-coral-300/60 bg-coral-100/40 p-3 text-sm dark:border-coral-500/30 dark:bg-coral-500/10">
          <p className="font-bold text-coral-600 dark:text-coral-300">Dónde está el fallo: {r.misconception.skill}</p>
          <p className="mt-0.5 text-fg-muted">{r.misconception.description}</p>
        </div>
      )}
      {(q.answer && q.type !== "mcq" && q.type !== "truefalse") && (
        <div className="rounded-2xl bg-surface-2 p-4">
          <p className="mb-1 text-xs font-bold tracking-wide text-fg-subtle uppercase">Respuesta modelo</p>
          <Markdown compact>{q.answer}</Markdown>
        </div>
      )}
      {q.steps && q.steps.length > 0 && (
        <div className="rounded-2xl border border-line p-4">
          <p className="mb-2 text-xs font-bold tracking-wide text-fg-subtle uppercase">Solución paso a paso</p>
          <ol className="space-y-2">
            {q.steps.map((s, i) => (
              <li key={i} className="flex gap-3">
                <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700 dark:bg-brand-500/15 dark:text-brand-200">{i + 1}</span>
                <Markdown compact className="flex-1 [&_p]:my-0">
                  {s}
                </Markdown>
              </li>
            ))}
          </ol>
        </div>
      )}
      <div className="rounded-2xl bg-brand-50/60 p-4 dark:bg-brand-500/10">
        <p className="mb-1 text-xs font-bold tracking-wide text-brand-700 uppercase dark:text-brand-200">Explicación</p>
        <Markdown compact>{q.explanation}</Markdown>
      </div>
      {r.gradedBy === "self" && onSelfScore && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold">¿Cómo te ha salido?</span>
          {[
            [1, "Bien"],
            [0.5, "A medias"],
            [0, "Mal"],
          ].map(([v, l]) => (
            <Button key={l} size="sm" variant={selfScored === v ? "primary" : "secondary"} onClick={() => { setSelfScored(v as number); onSelfScore(v as number); }}>
              {l}
            </Button>
          ))}
        </div>
      )}
    </motion.div>
  );
}

export function QuizPlayer({ quiz, tutorHref }: { quiz: Quiz; tutorHref: string }) {
  const isExam = quiz.kind === "exam";
  const qs = quiz.questions;
  const [idx, setIdx] = React.useState(0);
  const [answers, setAnswers] = React.useState<Record<string, QuizAnswer>>(() => Object.fromEntries(qs.map((q) => [q.id, { questionId: q.id }])));
  const [results, setResults] = React.useState<Record<string, QuizResult>>({});
  const [hints, setHints] = React.useState<Record<string, number>>({});
  const [checking, setChecking] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [finished, setFinished] = React.useState(false);
  const [selfScores, setSelfScores] = React.useState<Record<string, number>>({});
  const startedAt = React.useRef(new Date().toISOString());
  const [remaining, setRemaining] = React.useState(quiz.timeLimitSec ?? 0);
  const submitRef = React.useRef<() => void>(() => {});

  React.useEffect(() => {
    if (!isExam || !quiz.timeLimitSec || finished) return;
    const t = setInterval(() => {
      setRemaining((r) => {
        if (r <= 1) {
          clearInterval(t);
          toast.info("¡Tiempo! Entregando tu examen…");
          submitRef.current();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [isExam, quiz.timeLimitSec, finished]);

  const q = qs[idx];
  const a = answers[q?.id];
  const r = q ? results[q.id] : undefined;
  const hasAnswer = (x: QuizAnswer | undefined) => !!x && (x.choice != null || x.bool != null || !!x.text?.trim());

  const check = async () => {
    setChecking(true);
    try {
      const res = await fetch(`/api/quizzes/${quiz.id}/check`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...a, hintsUsed: hints[q.id] ?? 0 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResults((rs) => ({ ...rs, [q.id]: data.result }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo comprobar.");
    } finally {
      setChecking(false);
    }
  };

  const submitExam = async () => {
    if (submitting || finished) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/quizzes/${quiz.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ startedAt: startedAt.current, answers: Object.values(answers) }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResults(Object.fromEntries((data.results as QuizResult[]).map((x) => [x.questionId, x])));
      setFinished(true);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo entregar.");
    } finally {
      setSubmitting(false);
    }
  };
  submitRef.current = submitExam;

  const totals = React.useMemo(() => {
    const list = Object.values(results);
    const score = list.reduce((s, x) => s + (x.gradedBy === "self" ? (selfScores[x.questionId] ?? 0) * x.maxScore : x.score), 0);
    const max = qs.reduce((s, x) => s + x.points, 0);
    return { score: Math.round(score * 10) / 10, max, pct: max ? Math.round((score / max) * 100) : 0 };
  }, [results, selfScores, qs]);

  const wrongConcepts = [...new Set(qs.filter((x) => results[x.id] && results[x.id].correct === false && results[x.id].gradedBy !== "self").map((x) => x.concept))];

  /* ── Summary screen ── */
  if (finished || (!isExam && idx >= qs.length)) {
    const grade10 = Math.round((totals.pct / 10) * 10) / 10;
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="card relative overflow-hidden p-6 text-center sm:p-8">
          <div className="absolute inset-x-0 top-0 h-28 bg-brand-gradient opacity-10" />
          <Mascot size={72} mood={totals.pct >= 70 ? "wow" : totals.pct >= 40 ? "happy" : "thinking"} className="relative mx-auto" />
          <p className="relative mt-3 text-sm font-semibold text-fg-muted">{quiz.title}</p>
          <p className="relative font-display text-5xl font-extrabold">{isExam ? `${grade10}` : `${totals.pct}%`}</p>
          <p className="relative text-fg-muted">
            {isExam ? "sobre 10" : "de aciertos"} · {totals.score}/{totals.max} puntos
          </p>
          <p className="relative mt-3 font-semibold">
            {totals.pct >= 85 ? "¡Lo dominas! 🏆" : totals.pct >= 60 ? "¡Muy bien! Ya casi lo tienes. 💪" : totals.pct >= 40 ? "Vas por buen camino. Repasa los fallos." : "Toca repasar, pero ya sabes exactamente qué. 🧭"}
          </p>
          <div className="relative mt-5 flex flex-wrap justify-center gap-2">
            {wrongConcepts.length > 0 && (
              <Link href={`${tutorHref}&mode=repaso&q=${encodeURIComponent(`He fallado preguntas sobre: ${wrongConcepts.join(", ")}. ¿Me lo explicas de otra forma y me pones ejercicios parecidos?`)}`} className={buttonClasses("gradient")}>
                <MessageCircleQuestion className="size-4" /> Repasar mis fallos con el tutor
              </Link>
            )}
            <Button variant="secondary" onClick={() => location.reload()}>
              <RotateCcw className="size-4" /> Repetir
            </Button>
          </div>
        </div>
        {wrongConcepts.length > 0 && (
          <div className="card p-5">
            <p className="mb-2 font-bold">Conceptos para reforzar</p>
            <div className="flex flex-wrap gap-2">
              {wrongConcepts.map((c) => (
                <Badge key={c} tone="coral">
                  {c}
                </Badge>
              ))}
            </div>
          </div>
        )}
        {isExam && (
          <div className="space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <ListChecks className="size-5" /> Corrección
            </h2>
            {qs.map((x, i) => (
              <div key={x.id} className="card space-y-3 p-5">
                <div className="flex items-center gap-2">
                  <Badge tone="neutral">Pregunta {i + 1}</Badge>
                  <Badge tone="outline">{TYPE_LABEL[x.type]}</Badge>
                  <span className="ml-auto text-sm font-bold">
                    {results[x.id]?.score ?? 0}/{x.points}
                  </span>
                </div>
                <Markdown>{x.prompt}</Markdown>
                <AnswerInput q={x} value={answers[x.id]} onChange={() => {}} disabled result={results[x.id]} />
                {results[x.id] && <Feedback q={x} r={results[x.id]} onSelfScore={(s) => setSelfScores((m) => ({ ...m, [x.id]: s }))} />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ── Exam mode: all questions with navigator ── */
  if (isExam) {
    const answered = qs.filter((x) => hasAnswer(answers[x.id])).length;
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="sticky top-[68px] z-20 -mx-4 flex items-center gap-3 bg-bg/85 px-4 py-3 backdrop-blur-xl sm:mx-0 sm:rounded-2xl lg:top-[76px]">
          <div className="flex-1">
            <ProgressBar value={(answered / qs.length) * 100} size="sm" />
            <p className="mt-1 text-xs text-fg-muted">
              {answered}/{qs.length} respondidas
            </p>
          </div>
          {quiz.timeLimitSec ? (
            <Badge tone={remaining < 60 ? "coral" : "neutral"} className="px-3 py-1 text-sm tabular-nums">
              <Timer className="size-4" /> {formatDuration(remaining)}
            </Badge>
          ) : null}
          <Button
            variant="gradient"
            size="sm"
            loading={submitting}
            onClick={() => {
              if (answered < qs.length && !confirm(`Te quedan ${qs.length - answered} preguntas sin responder. ¿Entregar igualmente?`)) return;
              submitExam();
            }}
          >
            <Flag className="size-4" /> Entregar
          </Button>
        </div>
        {submitting && (
          <Notice tone="info" icon={<Loader2 className="size-4 animate-spin" />} title="Corrigiendo…">
            Las respuestas abiertas se corrigen con detalle; puede tardar unos segundos.
          </Notice>
        )}
        {qs.map((x, i) => (
          <div key={x.id} id={`q-${i}`} className="card scroll-mt-36 space-y-4 p-5">
            <div className="flex items-center gap-2">
              <Badge tone="brand">Pregunta {i + 1}</Badge>
              <Badge tone="outline">{TYPE_LABEL[x.type]}</Badge>
              <span className="ml-auto text-xs text-fg-subtle">{x.points} {x.points === 1 ? "punto" : "puntos"}</span>
            </div>
            <Markdown>{x.prompt}</Markdown>
            <AnswerInput q={x} value={answers[x.id]} disabled={submitting} onChange={(v) => setAnswers((m) => ({ ...m, [x.id]: v }))} />
          </div>
        ))}
      </div>
    );
  }

  /* ── Practice / exercises: one at a time with immediate feedback and hints ── */
  const usedHints = hints[q.id] ?? 0;
  const hintList = q.hints ?? [];
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center gap-3">
        <ProgressBar value={(idx / qs.length) * 100} className="flex-1" />
        <span className="text-sm font-bold text-fg-muted tabular-nums">
          {idx + 1}/{qs.length}
        </span>
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={q.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }} className="card space-y-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="outline">{TYPE_LABEL[q.type]}</Badge>
            <Badge tone={q.difficulty <= 2 ? "mint" : q.difficulty === 3 ? "sun" : "coral"}>Nivel {q.difficulty}</Badge>
            {q.concept && <span className="truncate text-xs text-fg-subtle">{q.concept}</span>}
          </div>
          <Markdown className="text-[1.05rem]">{q.prompt}</Markdown>
          <AnswerInput q={q} value={a} disabled={!!r || checking} result={r} onChange={(v) => setAnswers((m) => ({ ...m, [q.id]: v }))} />

          {!r && usedHints > 0 && (
            <div className="space-y-2">
              {hintList.slice(0, usedHints).map((h, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-2 rounded-2xl bg-sun-100/60 p-3 text-sm dark:bg-sun-500/10">
                  <Lightbulb className="mt-0.5 size-4 shrink-0 text-sun-500" />
                  <Markdown compact className="[&_p]:my-0">
                    {h}
                  </Markdown>
                </motion.div>
              ))}
            </div>
          )}

          {r && <Feedback q={q} r={r} onSelfScore={(s) => setSelfScores((m) => ({ ...m, [q.id]: s }))} />}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex gap-2">
              {idx > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setIdx(idx - 1)}>
                  <ChevronLeft className="size-4" /> Anterior
                </Button>
              )}
              {!r && usedHints < hintList.length && (
                <Button variant="ghost" size="sm" onClick={() => setHints((h) => ({ ...h, [q.id]: usedHints + 1 }))}>
                  <Lightbulb className="size-4" /> {usedHints === 0 ? "Dame una pista" : "Otra pista"}
                </Button>
              )}
            </div>
            {r ? (
              <Button variant="gradient" onClick={() => setIdx(idx + 1)}>
                {idx + 1 < qs.length ? "Siguiente" : "Ver resultado"} <ArrowRight className="size-4" />
              </Button>
            ) : (
              <Button variant="gradient" disabled={!hasAnswer(a)} loading={checking} onClick={check}>
                Comprobar
              </Button>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
      {Object.keys(results).length > 0 && (
        <p className="flex items-center justify-center gap-1.5 text-sm text-fg-muted">
          <Trophy className="size-4 text-sun-500" /> {Object.values(results).filter((x) => x.correct).length} aciertos hasta ahora
        </p>
      )}
    </div>
  );
}
