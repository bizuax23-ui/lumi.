"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, BookOpen, Check, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { createConversationAction, setConversationDocumentsAction } from "@/actions/tutor";
import { getSubject } from "@/lib/subjects";
import { cn } from "@/lib/utils";
import type { TutorMode } from "@/lib/types";

type Mode = { id: TutorMode; label: string; emoji: string; hint: string };

/** Hero composer on /tutor: pick a mode and (optionally) notes, then ask. */
export function TutorStart({ modes, docs, initialDoc }: { modes: Mode[]; docs: { id: string; title: string; subject: string }[]; initialDoc?: string }) {
  const router = useRouter();
  const [mode, setMode] = React.useState<TutorMode>("tutor");
  const [q, setQ] = React.useState("");
  const [selected, setSelected] = React.useState<string[]>(initialDoc ? [initialDoc] : []);
  const [picker, setPicker] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const current = modes.find((m) => m.id === mode)!;

  const start = async (question: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const { id } = await createConversationAction({ documentId: selected[0] ?? null, mode });
      if (selected.length > 1) await setConversationDocumentsAction(id, selected);
      router.push(`/tutor/${id}${question.trim() ? `?q=${encodeURIComponent(question.trim())}` : ""}`);
    } catch {
      toast.error("No se pudo empezar la conversación.");
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="scrollbar-none -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {modes.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-semibold transition-all",
              mode === m.id ? "border-brand-500 bg-brand-600 text-white shadow-[0_6px_18px_-8px_rgb(102_56_245/0.8)]" : "border-line bg-surface hover:border-brand-300",
            )}
          >
            <span>{m.emoji}</span> {m.label}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void start(q);
        }}
        className="rounded-[28px] border border-line bg-surface p-2.5 shadow-card transition-shadow focus-within:border-brand-300 focus-within:shadow-pop"
      >
        <textarea
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void start(q);
            }
          }}
          rows={3}
          placeholder={`${current.hint}… ¿Qué quieres aprender hoy?`}
          className="w-full resize-none bg-transparent px-3 py-2 text-lg outline-none placeholder:text-fg-subtle"
          aria-label="Tu pregunta"
          autoFocus
        />
        <div className="flex flex-wrap items-center gap-2 px-1">
          {selected.map((id) => {
            const d = docs.find((x) => x.id === id);
            if (!d) return null;
            return (
              <span key={id} className="flex max-w-56 items-center gap-1.5 rounded-full bg-surface-2 py-1 pr-1.5 pl-2.5 text-xs font-semibold">
                <span>{getSubject(d.subject).emoji}</span>
                <span className="truncate">{d.title}</span>
                <button type="button" onClick={() => setSelected(selected.filter((x) => x !== id))} aria-label="Quitar" className="rounded-full p-0.5 hover:bg-line">
                  <X className="size-3" />
                </button>
              </span>
            );
          })}
          <button type="button" onClick={() => setPicker((p) => !p)} className="flex items-center gap-1.5 rounded-full border border-dashed border-line px-3 py-1 text-xs font-semibold text-fg-muted hover:border-brand-300 hover:text-fg">
            <BookOpen className="size-3.5" /> {selected.length ? "Cambiar apuntes" : "Usar mis apuntes"}
          </button>
          <Button type="submit" variant="gradient" size="icon" className="ml-auto" loading={busy} aria-label="Preguntar">
            <ArrowUp className="size-5" />
          </Button>
        </div>
        {picker && (
          <div className="mt-2 max-h-64 space-y-1 overflow-y-auto border-t border-line p-1 pt-2">
            {docs.length === 0 && <p className="px-2 py-3 text-sm text-fg-muted">Aún no tienes apuntes procesados. Súbelos en «Mis apuntes».</p>}
            {docs.map((d) => {
              const on = selected.includes(d.id);
              return (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => setSelected(on ? selected.filter((x) => x !== d.id) : [...selected, d.id].slice(0, 5))}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm", on ? "bg-brand-50 dark:bg-brand-500/10" : "hover:bg-surface-2")}
                >
                  <span>{getSubject(d.subject).emoji}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{d.title}</span>
                  {on && <Check className="size-4 text-brand-600" />}
                </button>
              );
            })}
          </div>
        )}
      </form>
      <div className="flex flex-wrap gap-2">
        {["Explícame las derivadas desde cero", "¿Por qué el cielo es azul?", "Resume la Revolución Francesa en 5 ideas", "Ayúdame con el present perfect"].map((s) => (
          <button key={s} onClick={() => start(s)} className="rounded-full bg-surface-2 px-3 py-1.5 text-sm text-fg-muted transition-colors hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-500/10 dark:hover:text-brand-200">
            {s}
          </button>
        ))}
      </div>
    </div>
  );
}
