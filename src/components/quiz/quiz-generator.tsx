"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Zap, GraduationCap, Dumbbell, Sparkles, Target } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input, Notice, Select } from "@/components/ui/primitives";
import { SUBJECTS } from "@/lib/subjects";
import { cn } from "@/lib/utils";
import type { QuestionType } from "@/lib/types";

type Kind = "practice" | "exam" | "exercises";
const PRESETS: Record<Kind, { icon: typeof Zap; title: string; desc: string; types: QuestionType[]; count: number; time: number | null }> = {
  practice: { icon: Zap, title: "Test rápido", desc: "Corrección al momento y pistas", types: ["mcq", "truefalse", "short"], count: 8, time: null },
  exercises: { icon: Dumbbell, title: "Ejercicios", desc: "Dificultad progresiva, solución paso a paso", types: ["problem", "short"], count: 6, time: null },
  exam: { icon: GraduationCap, title: "Simulacro de examen", desc: "Cronometrado, nota sobre 10", types: ["mcq", "short", "essay", "problem"], count: 10, time: 45 },
};
const TYPE_OPTIONS: [QuestionType, string][] = [
  ["mcq", "Test"],
  ["truefalse", "V/F"],
  ["short", "Respuesta corta"],
  ["essay", "Desarrollo"],
  ["problem", "Problemas"],
];

export function QuizGenerator({
  documentId,
  documents,
  defaultSubject = "otros",
  aiReady,
  compact,
  preset = "practice",
}: {
  preset?: Kind;
  documentId?: string;
  documents?: { id: string; title: string; subject: string }[];
  defaultSubject?: string;
  aiReady: boolean;
  compact?: boolean;
}) {
  const router = useRouter();
  const [kind, setKind] = React.useState<Kind>(preset);
  const [types, setTypes] = React.useState<QuestionType[]>(aiReady ? PRESETS[preset].types : ["mcq", "truefalse", "short"]);
  const [count, setCount] = React.useState(PRESETS[preset].count);
  const [difficulty, setDifficulty] = React.useState(3);
  const [time, setTime] = React.useState<number | null>(PRESETS[preset].time);
  const [docId, setDocId] = React.useState(documentId ?? "");
  const [topic, setTopic] = React.useState("");
  const [subject, setSubject] = React.useState(defaultSubject);
  const [focusWeak, setFocusWeak] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  const pick = (k: Kind) => {
    setKind(k);
    setTypes(aiReady ? PRESETS[k].types : ["mcq", "truefalse", "short"]);
    setCount(PRESETS[k].count);
    setTime(PRESETS[k].time);
  };

  const submit = async () => {
    setBusy(true);
    try {
      const res = await fetch("/api/quizzes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: docId || null,
          topic: topic || undefined,
          subject,
          kind,
          count,
          types,
          difficulty,
          timeLimitMin: kind === "exam" ? time : null,
          focusWeak,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      router.push(`/practicar/${data.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo crear.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className={cn("grid gap-3", compact ? "sm:grid-cols-3" : "md:grid-cols-3")}>
        {(Object.keys(PRESETS) as Kind[]).map((k) => {
          const P = PRESETS[k];
          const disabled = !aiReady && k !== "practice";
          return (
            <button
              key={k}
              type="button"
              disabled={disabled}
              onClick={() => pick(k)}
              className={cn(
                "card flex items-start gap-3 p-4 text-left transition-all disabled:opacity-50",
                kind === k ? "ring-2 ring-brand-500" : "hover:shadow-card-hover",
              )}
            >
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-2xl", kind === k ? "bg-brand-gradient text-white" : "bg-surface-2 text-fg-muted")}>
                <P.icon className="size-5" />
              </span>
              <span>
                <span className="block font-bold">{P.title}</span>
                <span className="text-sm text-fg-muted">{disabled ? "Requiere IA" : P.desc}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="card grid gap-4 p-5 sm:grid-cols-2">
        {!documentId && (
          <>
            <Field label="Basado en mis apuntes" htmlFor="qg-doc">
              <Select id="qg-doc" value={docId} onChange={(e) => setDocId(e.target.value)}>
                <option value="">{aiReady ? "— Sin apuntes: elige un tema —" : "— Elige unos apuntes —"}</option>
                {(documents ?? []).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
              </Select>
            </Field>
            {!docId && aiReady && (
              <>
                <Field label="Tema" htmlFor="qg-topic">
                  <Input id="qg-topic" value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="Ej.: ecuaciones de segundo grado" />
                </Field>
                <Field label="Asignatura" htmlFor="qg-sub">
                  <Select id="qg-sub" value={subject} onChange={(e) => setSubject(e.target.value)}>
                    {SUBJECTS.map((s) => (
                      <option key={s.slug} value={s.slug}>
                        {s.emoji} {s.name}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}
          </>
        )}
        <div className="sm:col-span-2">
          <p className="mb-2 text-sm font-semibold">Tipos de pregunta</p>
          <div className="flex flex-wrap gap-2">
            {TYPE_OPTIONS.map(([t, l]) => {
              const on = types.includes(t);
              const disabled = !aiReady && (t === "essay" || t === "problem");
              return (
                <button
                  key={t}
                  type="button"
                  disabled={disabled}
                  onClick={() => setTypes(on ? types.filter((x) => x !== t) : [...types, t])}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors disabled:opacity-40",
                    on ? "border-transparent bg-brand-600 text-white" : "border-line bg-surface hover:bg-surface-2",
                  )}
                >
                  {l}
                </button>
              );
            })}
          </div>
        </div>
        <Field label={`Número de preguntas: ${count}`} htmlFor="qg-count">
          <input id="qg-count" type="range" min={3} max={kind === "exam" ? 25 : 15} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-full accent-brand-600" />
        </Field>
        {aiReady && (
          <Field label={`Dificultad: ${["", "Muy fácil", "Fácil", "Media", "Difícil", "Muy difícil"][difficulty]}`} htmlFor="qg-diff">
            <input id="qg-diff" type="range" min={1} max={5} value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))} className="w-full accent-brand-600" />
          </Field>
        )}
        {kind === "exam" && (
          <Field label="Tiempo límite" htmlFor="qg-time">
            <Select id="qg-time" value={time ?? 0} onChange={(e) => setTime(Number(e.target.value) || null)}>
              <option value={0}>Sin límite</option>
              {[15, 30, 45, 60, 90].map((m) => (
                <option key={m} value={m}>
                  {m} minutos
                </option>
              ))}
            </Select>
          </Field>
        )}
        {aiReady && (
          <label className="flex items-center gap-2.5 text-sm sm:col-span-2">
            <input type="checkbox" checked={focusWeak} onChange={(e) => setFocusWeak(e.target.checked)} className="size-4 accent-brand-600" />
            <Target className="size-4 text-brand-500" /> Insistir en los conceptos que aún no domino
          </label>
        )}
      </div>

      {!aiReady && (
        <Notice tone="pending" icon={<Sparkles className="size-4" />} title="Modo sin IA">
          Se crearán tests a partir de las definiciones detectadas en tus apuntes (análisis local). Los ejercicios, simulacros y la corrección de respuestas abiertas necesitan la IA configurada.
        </Notice>
      )}

      <Button variant="gradient" size="lg" className="w-full sm:w-auto" loading={busy} disabled={!types.length || (!docId && !topic.trim())} onClick={submit}>
        <Sparkles className="size-4" /> {busy ? "Preparando preguntas…" : "Crear y empezar"}
      </Button>
    </div>
  );
}
