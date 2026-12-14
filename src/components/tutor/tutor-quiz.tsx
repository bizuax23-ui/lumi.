"use client";
import * as React from "react";
import { Check, X, HelpCircle } from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { cn } from "@/lib/utils";

type Q = { question: string; options: string[]; correct: number; explanation?: string; concept?: string };

function parse(code: string): Q | null {
  try {
    const q = JSON.parse(code) as Q;
    if (!q.question || !Array.isArray(q.options) || q.options.length < 2 || typeof q.correct !== "number") return null;
    return q;
  } catch {
    return null;
  }
}

function hashKey(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return `q${(h >>> 0).toString(36)}`;
}

/** Interactive check-for-understanding question embedded in a tutor answer. */
export function TutorQuiz({
  code,
  streaming,
  answered,
  disabled,
  onAnswer,
}: {
  code: string;
  streaming: boolean;
  answered?: Record<string, { choice: number; correct: boolean }>;
  disabled?: boolean;
  onAnswer: (key: string, choice: number, correct: boolean, concept: string, q: Q) => void;
}) {
  const q = React.useMemo(() => parse(code), [code]);
  if (!q)
    return streaming ? (
      <div className="my-3 flex items-center gap-2 rounded-2xl border border-dashed border-brand-300 p-4 text-sm text-fg-muted">
        <HelpCircle className="size-4 animate-pulse text-brand-500" /> Preparando una pregunta…
      </div>
    ) : null;
  const key = hashKey(q.question);
  const ans = answered?.[key];
  return (
    <div className="my-4 overflow-hidden rounded-3xl border border-brand-200 bg-gradient-to-br from-brand-50/80 to-surface dark:border-brand-500/30 dark:from-brand-500/10">
      <div className="flex items-center gap-2 border-b border-brand-100 px-4 py-2 text-xs font-bold tracking-wide text-brand-700 uppercase dark:border-brand-500/20 dark:text-brand-200">
        <HelpCircle className="size-4" /> Comprueba si lo has entendido
      </div>
      <div className="space-y-3 p-4">
        <Markdown compact className="font-semibold [&_p]:my-0">
          {q.question}
        </Markdown>
        <div className="grid gap-2">
          {q.options.map((o, i) => {
            const chosen = ans?.choice === i;
            const right = ans && i === q.correct;
            const wrong = chosen && i !== q.correct;
            return (
              <button
                key={i}
                disabled={!!ans || disabled}
                onClick={() => onAnswer(key, i, i === q.correct, q.concept ?? "", q)}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border-2 bg-surface px-3.5 py-2.5 text-left text-sm transition-all",
                  !ans && "border-line hover:border-brand-400 hover:bg-brand-50/50 disabled:opacity-60 dark:hover:bg-brand-500/10",
                  right && "border-mint-500 bg-mint-100/70 dark:bg-mint-500/15",
                  wrong && "border-coral-500 bg-coral-100/70 dark:bg-coral-500/15",
                  ans && !right && !wrong && "border-line opacity-60",
                )}
              >
                <span className={cn("grid size-7 shrink-0 place-items-center rounded-lg text-xs font-bold", right ? "bg-mint-500 text-white" : wrong ? "bg-coral-500 text-white" : "bg-surface-2 text-fg-muted")}>
                  {right ? <Check className="size-4" /> : wrong ? <X className="size-4" /> : String.fromCharCode(65 + i)}
                </span>
                <Markdown compact className="flex-1 [&_p]:my-0">
                  {o}
                </Markdown>
              </button>
            );
          })}
        </div>
        {ans && (
          <div className={cn("rounded-2xl p-3 text-sm", ans.correct ? "bg-mint-100/60 dark:bg-mint-500/10" : "bg-coral-100/50 dark:bg-coral-500/10")}>
            <p className="mb-1 font-bold">{ans.correct ? "¡Correcto! 🎉" : "No es esa, pero de los errores se aprende. 💪"}</p>
            {q.explanation && <Markdown compact>{q.explanation}</Markdown>}
          </div>
        )}
      </div>
    </div>
  );
}
