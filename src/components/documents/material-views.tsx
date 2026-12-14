"use client";
import * as React from "react";
import { motion } from "motion/react";
import { BookOpen, ChevronDown, Eye, EyeOff, Lightbulb, AlertTriangle, Sparkles, HelpCircle, Clock, Target, Network, LayoutGrid, Check, X, RotateCcw } from "lucide-react";
import { Markdown } from "@/components/ui/markdown";
import { Badge } from "@/components/ui/primitives";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { OutlineNode } from "@/lib/types";
import type {
  SummaryContent,
  SectionsContent,
  ConceptsContent,
  OutlineContent,
  QuestionsContent,
  FlashcardsContent,
  ExamplesContent,
  StudyGuideContent,
} from "@/lib/material-schemas";

export type LocalAnalysisView = {
  language: string;
  wordCount: number;
  readingMinutes: number;
  keywords: { term: string; count: number }[];
  summary: { text: string; page: number }[];
  definitions: { term: string; definition: string; page: number }[];
  outline: OutlineNode;
  sections: { title: string; page: number; preview: string }[];
  questions: { question: string; answer: string | null; page: number; kind: string }[];
  flashcards: { front: string; back: string; page: number; concept: string }[];
};

type CiteFn = (page: number) => void;

function PageChip({ page, label = "p.", onCite }: { page: number | null | undefined; label?: string; onCite?: CiteFn }) {
  if (!page) return null;
  return (
    <button
      type="button"
      onClick={() => onCite?.(page)}
      className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-brand-50 px-1.5 py-0.5 text-[0.7rem] font-bold text-brand-700 transition-colors hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200"
      title="Ver en los apuntes"
    >
      <BookOpen className="size-3" /> {label} {page}
    </button>
  );
}

/* ── Summary ─────────────────────────────────────────────────────────────── */
export function SummaryView({ ai, local, onCite, pageLabel }: { ai?: SummaryContent | null; local: LocalAnalysisView; onCite: CiteFn; pageLabel: string }) {
  if (ai)
    return (
      <div className="space-y-5">
        <div className="rounded-3xl bg-brand-gradient p-5 text-white shadow-pop sm:p-6">
          <p className="mb-1 text-xs font-bold tracking-wider uppercase opacity-80">En una frase</p>
          <p className="font-display text-xl leading-snug font-bold sm:text-2xl">{ai.tldr}</p>
        </div>
        <div className="card p-5">
          <h3 className="mb-2 font-bold">Resumen breve</h3>
          <Markdown onCite={onCite}>{ai.short}</Markdown>
        </div>
        <div className="card p-5">
          <h3 className="mb-3 font-bold">Ideas clave</h3>
          <ul className="space-y-2.5">
            {ai.keyPoints.map((k, i) => (
              <li key={i} className="flex items-start gap-3">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-mint-100 text-xs font-bold text-mint-600 dark:bg-mint-500/15 dark:text-mint-300">
                  {i + 1}
                </span>
                <span className="flex-1 text-[0.95rem]">{k.text}</span>
                <PageChip page={k.page} label={pageLabel} onCite={onCite} />
              </li>
            ))}
          </ul>
        </div>
        <details className="card group p-5" open>
          <summary className="flex cursor-pointer list-none items-center justify-between font-bold">
            Resumen detallado <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          </summary>
          <Markdown className="mt-3" onCite={onCite}>
            {ai.detailed}
          </Markdown>
        </details>
        {ai.extra && (
          <div className="rounded-2xl border border-sun-300/70 bg-sun-100/50 p-4 dark:border-sun-500/30 dark:bg-sun-500/10">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wide text-sun-600 uppercase dark:text-sun-300">
              <Lightbulb className="size-3.5" /> Información complementaria (no está en tus apuntes)
            </p>
            <Markdown>{ai.extra}</Markdown>
          </div>
        )}
      </div>
    );
  return (
    <div className="space-y-5">
      <div className="card p-5">
        <h3 className="mb-1 font-bold">Frases más representativas</h3>
        <p className="mb-4 text-sm text-fg-muted">Seleccionadas automáticamente de tus apuntes, tal cual están escritas.</p>
        {local.summary.length === 0 ? (
          <p className="text-sm text-fg-muted">El texto es demasiado corto para resumirlo.</p>
        ) : (
          <ul className="space-y-3">
            {local.summary.map((s, i) => (
              <li key={i} className="flex items-start gap-3 border-l-[3px] border-brand-300 pl-3">
                <span className="flex-1 text-[0.95rem]">{s.text}</span>
                <PageChip page={s.page} label={pageLabel} onCite={onCite} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {local.keywords.length > 0 && (
        <div className="card p-5">
          <h3 className="mb-3 font-bold">Palabras clave</h3>
          <div className="flex flex-wrap gap-2">
            {local.keywords.map((k) => (
              <span key={k.term} className="rounded-full bg-surface-2 px-3 py-1 text-sm font-semibold">
                {k.term}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Sections (explanations) ─────────────────────────────────────────────── */
export function SectionsView({ ai, local, onCite, pageLabel }: { ai?: SectionsContent | null; local: LocalAnalysisView; onCite: CiteFn; pageLabel: string }) {
  const [open, setOpen] = React.useState(0);
  if (!ai)
    return (
      <div className="space-y-3">
        {local.sections.length === 0 && <p className="text-sm text-fg-muted">No se han detectado apartados en el documento.</p>}
        {local.sections.map((s, i) => (
          <div key={i} className="card p-4">
            <div className="flex items-start justify-between gap-3">
              <h3 className="font-bold">{s.title}</h3>
              <PageChip page={s.page} label={pageLabel} onCite={onCite} />
            </div>
            <p className="mt-1.5 text-sm text-fg-muted">{s.preview}</p>
          </div>
        ))}
      </div>
    );
  return (
    <div className="space-y-3">
      {ai.sections.map((s, i) => {
        const isOpen = open === i;
        return (
          <div key={i} className={cn("card overflow-hidden transition-shadow", isOpen && "shadow-card-hover")}>
            <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={isOpen}>
              <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl text-sm font-extrabold", isOpen ? "bg-brand-600 text-white" : "bg-surface-2 text-fg-muted")}>
                {i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{s.title}</span>
                <span className="text-xs text-fg-subtle">{s.pages}</span>
              </span>
              <ChevronDown className={cn("size-5 text-fg-subtle transition-transform", isOpen && "rotate-180")} />
            </button>
            {isOpen && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="space-y-4 border-t border-line px-4 pt-4 pb-5">
                <div className="rounded-2xl border border-brand-200 bg-brand-50/60 p-4 dark:border-brand-500/30 dark:bg-brand-500/10">
                  <p className="mb-1 flex items-center gap-1.5 text-xs font-bold tracking-wide text-brand-700 uppercase dark:text-brand-200">
                    <BookOpen className="size-3.5" /> Lo que dicen tus apuntes
                  </p>
                  <Markdown onCite={onCite}>{s.inYourNotes}</Markdown>
                </div>
                <div>
                  <p className="mb-1 flex items-center gap-1.5 text-sm font-bold">
                    <Sparkles className="size-4 text-brand-500" /> Explicado desde cero
                  </p>
                  <Markdown onCite={onCite}>{s.simple}</Markdown>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {s.analogy && (
                    <div className="rounded-2xl bg-mint-100/60 p-4 dark:bg-mint-500/10">
                      <p className="mb-1 text-xs font-bold tracking-wide text-mint-600 uppercase dark:text-mint-300">🧩 Analogía</p>
                      <Markdown compact>{s.analogy}</Markdown>
                    </div>
                  )}
                  {s.example && (
                    <div className="rounded-2xl bg-sky-100/60 p-4 dark:bg-sky-500/10">
                      <p className="mb-1 text-xs font-bold tracking-wide text-sky-600 uppercase dark:text-sky-300">✏️ Ejemplo</p>
                      <Markdown compact>{s.example}</Markdown>
                    </div>
                  )}
                </div>
                {s.watchOut && (
                  <div className="flex gap-3 rounded-2xl bg-coral-100/60 p-4 dark:bg-coral-500/10">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-coral-500" />
                    <div>
                      <p className="text-xs font-bold tracking-wide text-coral-600 uppercase dark:text-coral-300">Cuidado con</p>
                      <Markdown compact>{s.watchOut}</Markdown>
                    </div>
                  </div>
                )}
                <RevealQuestion question={s.check.question} answer={s.check.answer} />
              </motion.div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function RevealQuestion({ question, answer }: { question: string; answer: string }) {
  const [shown, setShown] = React.useState(false);
  return (
    <div className="rounded-2xl border border-dashed border-line-strong p-4">
      <p className="flex items-start gap-2 font-semibold">
        <HelpCircle className="mt-0.5 size-4 shrink-0 text-brand-500" /> {question}
      </p>
      {shown ? (
        <Markdown className="mt-2 text-fg-muted" compact>
          {answer}
        </Markdown>
      ) : (
        <Button size="sm" variant="soft" className="mt-3" onClick={() => setShown(true)}>
          <Eye className="size-4" /> Piénsalo y luego mira la respuesta
        </Button>
      )}
    </div>
  );
}

/* ── Concepts ────────────────────────────────────────────────────────────── */
export function ConceptsView({ ai, local, onCite, pageLabel }: { ai?: ConceptsContent | null; local: LocalAnalysisView; onCite: CiteFn; pageLabel: string }) {
  const items = ai
    ? ai.concepts
    : local.definitions.map((d) => ({ term: d.term, definition: d.definition, source: "apuntes" as const, page: d.page, example: null, related: [] as string[] }));
  if (!items.length)
    return (
      <p className="text-sm text-fg-muted">
        No se han encontrado definiciones explícitas en el texto (frases del tipo «X es…» o «Se denomina X a…»).
      </p>
    );
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {items.map((c, i) => (
        <div key={i} className="card flex flex-col gap-2 p-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg leading-tight font-bold">{c.term}</h3>
            <PageChip page={c.page} label={pageLabel} onCite={onCite} />
          </div>
          <p className="text-[0.95rem] text-fg-muted">{c.definition}</p>
          {c.example && <p className="rounded-xl bg-surface-2 px-3 py-2 text-sm">✏️ {c.example}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1">
            {c.source === "complementario" ? (
              <Badge tone="sun">Complementario</Badge>
            ) : (
              <Badge tone="brand">
                <BookOpen className="size-3" /> De tus apuntes
              </Badge>
            )}
            {c.related.slice(0, 4).map((r) => (
              <Badge key={r} tone="outline">
                {r}
              </Badge>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/* ── Concept map ─────────────────────────────────────────────────────────── */
const BRANCH_COLORS = ["#7a52ff", "#10b981", "#f59e0b", "#3b82f6", "#ec4899", "#ef4444", "#14b8a6"];

export function outlineFromAI(o: OutlineContent): OutlineNode {
  return {
    label: o.root,
    children: o.branches.map((b) => ({
      label: b.label,
      note: b.note ?? undefined,
      page: b.page,
      children: b.children.map((c) => ({
        label: c.label,
        note: c.note ?? undefined,
        page: c.page,
        children: c.children.map((l) => ({ label: l.label, note: l.note ?? undefined, page: l.page })),
      })),
    })),
  };
}

function mermaidLabel(s: string) {
  return s.replace(/[()[\]{}"`<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "·";
}

export function toMermaidMindmap(root: OutlineNode) {
  const lines = ["mindmap", `  root((${mermaidLabel(root.label)}))`];
  const walk = (n: OutlineNode, depth: number) => {
    for (const c of n.children ?? []) {
      lines.push(`${"  ".repeat(depth + 2)}${mermaidLabel(c.label)}`);
      if (depth < 3) walk(c, depth + 1);
    }
  };
  walk(root, 0);
  return lines.join("\n");
}

export function ConceptMap({ tree, links, onCite }: { tree: OutlineNode; links?: OutlineContent["links"]; onCite: CiteFn }) {
  const [view, setView] = React.useState<"cards" | "diagram">("cards");
  const branches = tree.children ?? [];
  const Mermaid = React.useMemo(() => React.lazy(() => import("@/components/ui/mermaid-block")), []);
  if (!branches.length) return <p className="text-sm text-fg-muted">No se ha detectado una estructura de apartados en el documento.</p>;
  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-1">
        <Button size="sm" variant={view === "cards" ? "soft" : "ghost"} onClick={() => setView("cards")}>
          <LayoutGrid className="size-4" /> Ramas
        </Button>
        <Button size="sm" variant={view === "diagram" ? "soft" : "ghost"} onClick={() => setView("diagram")}>
          <Network className="size-4" /> Diagrama
        </Button>
      </div>
      {view === "diagram" ? (
        <React.Suspense fallback={<div className="skeleton h-80 rounded-3xl" />}>
          <Mermaid code={toMermaidMindmap(tree)} />
        </React.Suspense>
      ) : (
        <div className="relative">
          <div className="mx-auto mb-6 w-fit max-w-full rounded-3xl bg-ink-900 px-6 py-3 text-center font-display text-lg font-bold text-white shadow-float dark:bg-white dark:text-ink-900">
            {tree.label}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {branches.map((b, i) => {
              const color = BRANCH_COLORS[i % BRANCH_COLORS.length];
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="card overflow-hidden"
                >
                  <div className="flex items-start justify-between gap-2 px-4 py-3" style={{ background: `color-mix(in oklab, ${color} 14%, var(--surface))` }}>
                    <div>
                      <p className="font-bold" style={{ color }}>
                        {b.label}
                      </p>
                      {b.note && <p className="text-xs text-fg-muted">{b.note}</p>}
                    </div>
                    <PageChip page={b.page} onCite={onCite} />
                  </div>
                  {(b.children ?? []).length > 0 && (
                    <ul className="space-y-2 p-4">
                      {b.children!.map((c, j) => (
                        <li key={j} className="relative pl-4">
                          <span className="absolute top-2 left-0 size-2 rounded-full" style={{ background: color }} />
                          <span className="text-sm font-semibold">{c.label}</span>
                          {c.note && <span className="text-sm text-fg-muted"> — {c.note}</span>}
                          {(c.children ?? []).length > 0 && (
                            <div className="mt-1.5 flex flex-wrap gap-1">
                              {c.children!.map((l, k) => (
                                <span key={k} className="rounded-lg bg-surface-2 px-2 py-0.5 text-xs" title={l.note}>
                                  {l.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </motion.div>
              );
            })}
          </div>
          {links && links.length > 0 && (
            <div className="card mt-4 p-4">
              <p className="mb-2 text-sm font-bold">Relaciones entre ramas</p>
              <ul className="space-y-1.5 text-sm">
                {links.map((l, i) => (
                  <li key={i}>
                    <span className="font-semibold">{l.from}</span> <span className="text-fg-subtle">→ {l.label} →</span>{" "}
                    <span className="font-semibold">{l.to}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ── Questions ───────────────────────────────────────────────────────────── */
const KIND_LABEL: Record<string, string> = {
  comprension: "Comprensión",
  aplicacion: "Aplicación",
  relacion: "Relación",
  razonamiento: "Razonamiento",
  definition: "Definición",
  section: "Desarrollo",
  cloze: "Completar",
};

export function QuestionsView({ ai, local, onCite, pageLabel }: { ai?: QuestionsContent | null; local: LocalAnalysisView; onCite: CiteFn; pageLabel: string }) {
  const items = ai
    ? ai.questions.map((q) => ({ question: q.question, answer: q.answer as string | null, page: q.page, kind: q.kind, difficulty: q.difficulty as string | null }))
    : local.questions.map((q) => ({ ...q, difficulty: null as string | null }));
  const [shown, setShown] = React.useState<Record<number, boolean>>({});
  const [score, setScore] = React.useState<Record<number, boolean>>({});
  const known = Object.values(score).filter(Boolean).length;
  if (!items.length) return <p className="text-sm text-fg-muted">No hay suficiente contenido para generar preguntas.</p>;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-fg-muted">
        <span>Intenta responder mentalmente (o en voz alta) antes de mirar: recuperar la información es lo que la fija.</span>
        {Object.keys(score).length > 0 && (
          <Badge tone="mint">
            {known}/{Object.keys(score).length} las sabías
          </Badge>
        )}
      </div>
      {items.map((q, i) => (
        <div key={i} className="card p-4">
          <div className="flex items-start gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-surface-2 text-xs font-bold text-fg-muted">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{q.question}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <Badge tone="outline">{KIND_LABEL[q.kind] ?? q.kind}</Badge>
                {q.difficulty && <Badge tone={q.difficulty === "facil" ? "mint" : q.difficulty === "media" ? "sun" : "coral"}>{q.difficulty === "facil" ? "Fácil" : q.difficulty === "media" ? "Media" : "Difícil"}</Badge>}
                <PageChip page={q.page} label={pageLabel} onCite={onCite} />
              </div>
              {shown[i] ? (
                <div className="mt-3 rounded-2xl bg-surface-2 p-3">
                  {q.answer ? <Markdown compact>{q.answer}</Markdown> : <p className="text-sm text-fg-muted">Busca la respuesta en la página indicada de tus apuntes.</p>}
                  {score[i] === undefined ? (
                    <div className="mt-3 flex gap-2">
                      <Button size="xs" variant="soft" onClick={() => setScore((s) => ({ ...s, [i]: true }))}>
                        <Check className="size-3.5" /> La sabía
                      </Button>
                      <Button size="xs" variant="ghost" onClick={() => setScore((s) => ({ ...s, [i]: false }))}>
                        <X className="size-3.5" /> No la sabía
                      </Button>
                    </div>
                  ) : (
                    <p className={cn("mt-2 text-xs font-semibold", score[i] ? "text-mint-600" : "text-coral-600")}>
                      {score[i] ? "¡Bien! 🎉" : "Apúntala para repasarla. 💪"}
                    </p>
                  )}
                </div>
              ) : (
                <Button size="sm" variant="ghost" className="mt-2 -ml-2" onClick={() => setShown((s) => ({ ...s, [i]: true }))}>
                  <Eye className="size-4" /> Ver respuesta
                </Button>
              )}
            </div>
          </div>
        </div>
      ))}
      {Object.keys(shown).length > 0 && (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setShown({});
            setScore({});
          }}
        >
          <EyeOff className="size-4" /> Ocultar todas las respuestas
        </Button>
      )}
    </div>
  );
}

/* ── Flashcards preview ──────────────────────────────────────────────────── */
export function FlipCard({ front, back, className }: { front: React.ReactNode; back: React.ReactNode; className?: string }) {
  const [flipped, setFlipped] = React.useState(false);
  return (
    <button
      type="button"
      onClick={() => setFlipped((f) => !f)}
      className={cn("group relative h-44 w-full [perspective:1000px]", className)}
      aria-label={flipped ? "Ver anverso" : "Ver reverso"}
    >
      <div className={cn("relative size-full transition-transform duration-500 [transform-style:preserve-3d]", flipped && "[transform:rotateY(180deg)]")}>
        <div className="card absolute inset-0 flex items-center justify-center overflow-hidden p-4 text-center font-semibold [backface-visibility:hidden]">
          <span className="line-clamp-5">{front}</span>
          <RotateCcw className="absolute right-3 bottom-3 size-3.5 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
        </div>
        <div className="absolute inset-0 flex items-center justify-center overflow-hidden rounded-3xl bg-brand-gradient p-4 text-center text-sm text-white shadow-pop [backface-visibility:hidden] [transform:rotateY(180deg)]">
          <span className="line-clamp-6">{back}</span>
        </div>
      </div>
    </button>
  );
}

export function FlashcardsPreview({ cards }: { cards: { front: string; back: string }[] }) {
  if (!cards.length) return <p className="text-sm text-fg-muted">No se han podido crear tarjetas con este contenido.</p>;
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map((c, i) => (
        <FlipCard key={i} front={c.front} back={c.back} />
      ))}
    </div>
  );
}

/* ── Examples ────────────────────────────────────────────────────────────── */
export function ExamplesView({ ai, onCite, pageLabel }: { ai: ExamplesContent; onCite: CiteFn; pageLabel: string }) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {ai.examples.map((e, i) => (
        <div key={i} className="card flex flex-col gap-3 p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <Badge tone="sky">{e.concept}</Badge>
              <h3 className="mt-2 text-lg font-bold">{e.title}</h3>
            </div>
            <PageChip page={e.page} label={pageLabel} onCite={onCite} />
          </div>
          <p className="rounded-2xl bg-surface-2 p-3 text-sm">{e.scenario}</p>
          <Markdown compact>{e.explanation}</Markdown>
        </div>
      ))}
    </div>
  );
}

/* ── Study guide ─────────────────────────────────────────────────────────── */
export function StudyGuideView({ ai, docId }: { ai: StudyGuideContent; docId: string }) {
  const storageKey = `lumi-guide:${docId}`;
  const [done, setDone] = React.useState<number[]>([]);
  React.useEffect(() => {
    try {
      setDone(JSON.parse(localStorage.getItem(storageKey) ?? "[]"));
    } catch {}
  }, [storageKey]);
  const toggle = (i: number) =>
    setDone((d) => {
      const n = d.includes(i) ? d.filter((x) => x !== i) : [...d, i];
      localStorage.setItem(storageKey, JSON.stringify(n));
      return n;
    });
  const total = ai.steps.reduce((a, s) => a + s.minutes, 0);
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
      <div className="space-y-4">
        <div className="card p-5">
          <p className="text-[0.95rem]">{ai.overview}</p>
          <p className="mt-3 flex items-center gap-1.5 text-sm text-fg-muted">
            <Clock className="size-4" /> Unos {total} minutos en total · {done.length}/{ai.steps.length} pasos completados
          </p>
        </div>
        <ol className="relative space-y-3">
          {ai.steps.map((s, i) => {
            const isDone = done.includes(i);
            return (
              <li key={i} className={cn("card flex gap-4 p-4 transition-opacity", isDone && "opacity-70")}>
                <button
                  type="button"
                  onClick={() => toggle(i)}
                  aria-pressed={isDone}
                  aria-label={isDone ? "Marcar como pendiente" : "Marcar como hecho"}
                  className={cn(
                    "grid size-9 shrink-0 place-items-center rounded-full border-2 font-bold transition-all",
                    isDone ? "border-mint-500 bg-mint-500 text-white" : "border-line-strong text-fg-muted hover:border-brand-500",
                  )}
                >
                  {isDone ? <Check className="size-4" /> : i + 1}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className={cn("font-bold", isDone && "line-through")}>{s.title}</h3>
                    <Badge tone="neutral">
                      <Clock className="size-3" /> {s.minutes} min
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-fg-muted">{s.what}</p>
                  <ul className="mt-2 space-y-1 text-sm">
                    {s.activities.map((a, j) => (
                      <li key={j} className="flex gap-2">
                        <span className="text-brand-500">▸</span> {a}
                      </li>
                    ))}
                  </ul>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="space-y-4">
        <div className="card p-4">
          <p className="mb-2 flex items-center gap-1.5 text-sm font-bold">
            <Target className="size-4 text-brand-500" /> Objetivos
          </p>
          <ul className="space-y-1.5 text-sm">
            {ai.goals.map((g, i) => (
              <li key={i}>• {g}</li>
            ))}
          </ul>
        </div>
        {ai.prerequisites.length > 0 && (
          <div className="card p-4">
            <p className="mb-2 text-sm font-bold">Conviene saber antes</p>
            <ul className="space-y-1.5 text-sm text-fg-muted">
              {ai.prerequisites.map((g, i) => (
                <li key={i}>• {g}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="card p-4">
          <p className="mb-2 text-sm font-bold">¿Lo dominas? Compruébalo</p>
          <ul className="space-y-1.5 text-sm text-fg-muted">
            {ai.selfCheck.map((g, i) => (
              <li key={i}>□ {g}</li>
            ))}
          </ul>
        </div>
        {ai.commonMistakes.length > 0 && (
          <div className="rounded-3xl bg-coral-100/60 p-4 dark:bg-coral-500/10">
            <p className="mb-2 text-sm font-bold text-coral-600 dark:text-coral-300">Errores frecuentes</p>
            <ul className="space-y-1.5 text-sm">
              {ai.commonMistakes.map((g, i) => (
                <li key={i}>⚠️ {g}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Original text ───────────────────────────────────────────────────────── */
export function TextView({
  pages,
  pageLabel,
  focusPage,
}: {
  pages: { page: number; text: string }[];
  pageLabel: string;
  focusPage: number | null;
}) {
  const refs = React.useRef<Record<number, HTMLElement | null>>({});
  React.useEffect(() => {
    if (focusPage && refs.current[focusPage]) {
      refs.current[focusPage]!.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [focusPage]);
  return (
    <div className="space-y-4">
      {pages.map((p) => (
        <section
          key={p.page}
          ref={(el) => {
            refs.current[p.page] = el;
          }}
          className={cn("card scroll-mt-28 p-5 transition-shadow", focusPage === p.page && "ring-2 ring-brand-400")}
        >
          <p className="mb-3 text-xs font-bold tracking-wider text-fg-subtle uppercase">
            {pageLabel} {p.page}
          </p>
          <div className="text-[0.95rem] leading-relaxed whitespace-pre-wrap">{p.text}</div>
        </section>
      ))}
    </div>
  );
}
