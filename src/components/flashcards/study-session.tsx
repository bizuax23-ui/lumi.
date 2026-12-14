"use client";
import * as React from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "motion/react";
import { toast } from "sonner";
import { Eye, PartyPopper, ChevronLeft } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/button";
import { ProgressBar } from "@/components/ui/primitives";
import { Markdown } from "@/components/ui/markdown";
import { Mascot } from "@/components/brand/logo";
import { reviewCardAction } from "@/actions/flashcards";
import { cn } from "@/lib/utils";

export type StudyCard = { id: string; front: string; back: string; state: number; previews: Record<number, string> };

function humanInterval(iso: string) {
  const mins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60000));
  if (mins < 60) return `${mins} min`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} h`;
  const d = Math.round(h / 24);
  if (d < 31) return `${d} d`;
  const m = Math.round(d / 30);
  return m < 12 ? `${m} mes${m > 1 ? "es" : ""}` : `${Math.round(m / 12)} año${m >= 24 ? "s" : ""}`;
}

const RATINGS = [
  { r: 1, label: "Otra vez", key: "1", cls: "bg-coral-500 text-white hover:bg-coral-600" },
  { r: 2, label: "Difícil", key: "2", cls: "bg-sun-400 text-ink-900 hover:bg-sun-300" },
  { r: 3, label: "Bien", key: "3", cls: "bg-mint-500 text-white hover:bg-mint-600" },
  { r: 4, label: "Fácil", key: "4", cls: "bg-sky-500 text-white hover:bg-sky-600" },
];

export function StudySession({ deckId, title, cards }: { deckId: string; title: string; cards: StudyCard[] }) {
  const [queue, setQueue] = React.useState(cards);
  const [shown, setShown] = React.useState(false);
  const [done, setDone] = React.useState(0);
  const [stats, setStats] = React.useState({ again: 0, good: 0 });
  const total = cards.length;
  const card = queue[0];

  const rate = React.useCallback(
    async (r: number) => {
      if (!card) return;
      setShown(false);
      setStats((s) => ({ again: s.again + (r === 1 ? 1 : 0), good: s.good + (r >= 3 ? 1 : 0) }));
      // "Again" keeps the card in this session (it comes back after a few others).
      setQueue((q) => {
        const rest = q.slice(1);
        if (r === 1) rest.splice(Math.min(3, rest.length), 0, { ...card, state: 1 });
        return rest;
      });
      if (r !== 1) setDone((d) => d + 1);
      const res = await reviewCardAction(card.id, r);
      if ("error" in res) toast.error(res.error);
    },
    [card],
  );

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT") return;
      if (!shown && (e.key === " " || e.key === "Enter")) {
        e.preventDefault();
        setShown(true);
      } else if (shown && ["1", "2", "3", "4"].includes(e.key)) rate(Number(e.key));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shown, rate]);

  if (!card)
    return (
      <div className="mx-auto max-w-md py-10 text-center">
        <Mascot size={88} mood="wow" className="mx-auto" />
        <h2 className="mt-4 flex items-center justify-center gap-2 text-2xl font-extrabold">
          <PartyPopper className="size-6 text-sun-500" /> ¡Sesión completada!
        </h2>
        <p className="mt-2 text-fg-muted">
          {total} tarjetas repasadas · {stats.good} bien a la primera{stats.again ? ` · ${stats.again} para reforzar` : ""}.
          Lumi te avisará cuando toque volver a verlas.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href={deckId === "todo" ? "/repaso" : `/repaso/${deckId}`} className={buttonClasses("secondary")}>
            Ver mazo
          </Link>
          <Link href="/repaso" className={buttonClasses("gradient")}>
            Otros mazos
          </Link>
        </div>
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <Link href={deckId === "todo" ? "/repaso" : `/repaso/${deckId}`} className="grid size-10 place-items-center rounded-xl hover:bg-surface-2" aria-label="Salir">
          <ChevronLeft className="size-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{title}</p>
          <ProgressBar value={(done / total) * 100} size="sm" className="mt-1" />
        </div>
        <span className="text-sm font-bold text-fg-muted tabular-nums">
          {done}/{total}
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={card.id + queue.length}
          initial={{ opacity: 0, y: 16, rotate: -1 }}
          animate={{ opacity: 1, y: 0, rotate: 0 }}
          exit={{ opacity: 0, x: -40 }}
          transition={{ duration: 0.22 }}
          className="card flex min-h-[320px] flex-col p-6 sm:p-8"
        >
          {card.state === 0 && <span className="mb-3 w-fit rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-bold text-sky-600 dark:bg-sky-500/15 dark:text-sky-300">Nueva</span>}
          <div className="flex flex-1 flex-col justify-center text-center">
            <Markdown className="text-xl font-semibold sm:text-2xl [&_p]:my-1">{card.front}</Markdown>
            {shown && (
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-6 border-t border-dashed border-line-strong pt-6">
                <Markdown className="text-lg text-fg-muted">{card.back}</Markdown>
              </motion.div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>

      {!shown ? (
        <Button variant="gradient" size="lg" className="w-full" onClick={() => setShown(true)}>
          <Eye className="size-5" /> Mostrar respuesta <span className="ml-1 hidden text-xs opacity-70 sm:inline">(espacio)</span>
        </Button>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {RATINGS.map((x) => (
            <button key={x.r} onClick={() => rate(x.r)} className={cn("flex flex-col items-center rounded-2xl py-3 font-bold transition-transform active:scale-95", x.cls)}>
              <span className="text-sm sm:text-base">{x.label}</span>
              <span className="text-[0.7rem] font-semibold opacity-80">{card.previews[x.r] ? humanInterval(card.previews[x.r]) : ""}</span>
            </button>
          ))}
        </div>
      )}
      <p className="text-center text-xs text-fg-subtle">Sé sincero: la repetición espaciada funciona si valoras de verdad lo que recordabas.</p>
    </div>
  );
}
