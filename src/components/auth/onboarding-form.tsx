"use client";

import { useActionState, useState } from "react";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { completeOnboardingAction, type FormState } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Input, Notice } from "@/components/ui/primitives";
import { LEVELS, SUBJECTS } from "@/lib/subjects";
import { cn } from "@/lib/utils";
import { Mascot } from "@/components/brand/logo";

const GOALS = [
  { slug: "aprobar", label: "Aprobar los exámenes", emoji: "✅" },
  { slug: "notas", label: "Subir mis notas", emoji: "📈" },
  { slug: "entender", label: "Entender, no memorizar", emoji: "💡" },
  { slug: "organizarme", label: "Organizarme mejor", emoji: "🗓️" },
  { slug: "selectividad", label: "Preparar la selectividad/PAU", emoji: "🎓" },
  { slug: "idiomas", label: "Aprender idiomas", emoji: "🌍" },
];

const STYLES = [
  { slug: "equilibrado", label: "Equilibrado", text: "Un poco de todo", emoji: "⚖️" },
  { slug: "visual", label: "Visual", text: "Esquemas, tablas, diagramas", emoji: "🗺️" },
  { slug: "ejemplos", label: "Con ejemplos", text: "Situaciones de la vida real", emoji: "🍕" },
  { slug: "pasos", label: "Paso a paso", text: "Sin saltarse nada", emoji: "🪜" },
];

export function OnboardingForm({ name }: { name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(completeOnboardingAction, undefined);
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<string>("eso");
  const [subjects, setSubjects] = useState<string[]>([]);
  const [goals, setGoals] = useState<string[]>([]);
  const [style, setStyle] = useState("equilibrado");
  const [minutes, setMinutes] = useState(20);

  const toggle = (list: string[], set: (v: string[]) => void, v: string) =>
    set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const steps = ["Tu nivel", "Asignaturas", "Cómo aprendes"];
  const canNext = step === 0 ? !!level : step === 1 ? subjects.length > 0 : true;

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="level" value={level} />
      {subjects.map((s) => (
        <input key={s} type="hidden" name="subjects" value={s} />
      ))}
      {goals.map((g) => (
        <input key={g} type="hidden" name="goals" value={g} />
      ))}
      <input type="hidden" name="explanationStyle" value={style} />
      <input type="hidden" name="dailyGoalMinutes" value={minutes} />

      <div className="flex items-center gap-4">
        <Mascot size={64} mood={step === 2 ? "wow" : "happy"} className="shrink-0" />
        <div>
          <p className="text-sm font-semibold text-brand-600">
            Paso {step + 1} de {steps.length} · {steps[step]}
          </p>
          <h1 className="text-2xl font-extrabold sm:text-3xl">
            {step === 0 && `¡Encantado, ${name.split(" ")[0]}! ¿Qué estudias?`}
            {step === 1 && "¿Qué asignaturas tienes?"}
            {step === 2 && "¿Cómo te gusta aprender?"}
          </h1>
        </div>
      </div>
      <div className="flex gap-1.5">
        {steps.map((_, i) => (
          <div key={i} className={cn("h-1.5 flex-1 rounded-full", i <= step ? "bg-brand-500" : "bg-surface-3")} />
        ))}
      </div>

      {state?.error && <Notice tone="danger">{state.error}</Notice>}

      {step === 0 && (
        <div className="animate-fade-up space-y-5">
          <div className="grid grid-cols-2 gap-2.5">
            {LEVELS.map((l) => (
              <button
                type="button"
                key={l.slug}
                onClick={() => setLevel(l.slug)}
                className={cn(
                  "rounded-2xl border-2 px-4 py-3.5 text-left font-semibold transition-all",
                  level === l.slug
                    ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200"
                    : "border-line bg-surface hover:border-line-strong",
                )}
              >
                {l.name}
              </button>
            ))}
          </div>
          <div>
            <label htmlFor="grade" className="mb-1.5 block text-sm font-semibold">
              Curso (opcional)
            </label>
            <Input id="grade" name="grade" placeholder="Ej.: 3º ESO, 1º de Bachillerato, 2º de Biología…" maxLength={40} />
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="animate-fade-up flex flex-wrap gap-2">
          {SUBJECTS.map((s) => {
            const on = subjects.includes(s.slug);
            return (
              <button
                type="button"
                key={s.slug}
                onClick={() => toggle(subjects, setSubjects, s.slug)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border-2 px-3.5 py-2 text-sm font-semibold transition-all",
                  on ? "scale-[1.03]" : "border-transparent opacity-80 hover:opacity-100",
                )}
                style={on ? { background: s.soft, color: s.color, borderColor: s.color } : { background: s.soft, color: s.color }}
                aria-pressed={on}
              >
                {on ? <Check className="size-4" /> : <span aria-hidden>{s.emoji}</span>}
                {s.name}
              </button>
            );
          })}
        </div>
      )}

      {step === 2 && (
        <div className="animate-fade-up space-y-6">
          <div>
            <p className="mb-2 text-sm font-semibold">Cuando algo me cuesta, prefiero que me lo expliquen…</p>
            <div className="grid grid-cols-2 gap-2.5">
              {STYLES.map((s) => (
                <button
                  type="button"
                  key={s.slug}
                  onClick={() => setStyle(s.slug)}
                  className={cn(
                    "rounded-2xl border-2 p-3 text-left transition-all",
                    style === s.slug ? "border-brand-500 bg-brand-50 dark:bg-brand-500/15" : "border-line bg-surface",
                  )}
                >
                  <span className="text-xl">{s.emoji}</span>
                  <p className="mt-1 font-bold">{s.label}</p>
                  <p className="text-xs text-fg-muted">{s.text}</p>
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Mis objetivos</p>
            <div className="flex flex-wrap gap-2">
              {GOALS.map((g) => {
                const on = goals.includes(g.slug);
                return (
                  <button
                    type="button"
                    key={g.slug}
                    onClick={() => toggle(goals, setGoals, g.slug)}
                    className={cn(
                      "rounded-full border-2 px-3.5 py-2 text-sm font-semibold transition-all",
                      on ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200" : "border-line bg-surface",
                    )}
                    aria-pressed={on}
                  >
                    {g.emoji} {g.label}
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">
              Meta diaria: <span className="text-brand-600">{minutes} minutos</span>
            </p>
            <div className="flex gap-2">
              {[10, 20, 30, 45, 60].map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMinutes(m)}
                  className={cn(
                    "flex-1 rounded-xl border-2 py-2 text-sm font-bold",
                    minutes === m ? "border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-200" : "border-line",
                  )}
                >
                  {m}′
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-3 pt-2">
        {step > 0 && (
          <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft className="size-4" /> Atrás
          </Button>
        )}
        {step < steps.length - 1 ? (
          // Distinct keys: reusing the same <button> node and flipping type="button"→"submit"
          // during the click would submit the form before the last step.
          <Button key="next" type="button" className="flex-1" disabled={!canNext} onClick={() => setStep((s) => s + 1)}>
            Continuar <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button key="submit" type="submit" variant="gradient" className="flex-1" loading={pending}>
            ¡Empezar a aprender! 🚀
          </Button>
        )}
      </div>
    </form>
  );
}
