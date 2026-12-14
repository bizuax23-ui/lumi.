"use client";

import Link from "next/link";
import { ChevronDown, Headphones, Loader2, Pause, Play, Redo2, SkipBack, SkipForward, Undo2, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { useAudioPlayer } from "./player-provider";
import { cn, formatDuration } from "@/lib/utils";

const RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

function SpeakerDot({ speaker }: { speaker: "A" | "B" }) {
  return (
    <span
      className={cn(
        "grid size-7 shrink-0 place-items-center rounded-full text-[0.7rem] font-bold text-white",
        speaker === "A" ? "bg-brand-500" : "bg-pink-500",
      )}
    >
      {speaker === "A" ? "Lu" : "Mo"}
    </span>
  );
}

export function PlayerControls({ big }: { big?: boolean }) {
  const p = useAudioPlayer();
  const btn = "grid place-items-center rounded-full text-fg transition-colors hover:bg-surface-2";
  return (
    <div className={cn("flex items-center justify-center", big ? "gap-4" : "gap-1")}>
      <button onClick={p.prev} className={cn(btn, big ? "size-12" : "size-9")} aria-label="Anterior">
        <SkipBack className={big ? "size-6" : "size-4"} />
      </button>
      <button onClick={() => p.skip(-15)} className={cn(btn, big ? "size-12" : "hidden size-9 sm:grid")} aria-label="Retroceder">
        <Undo2 className={big ? "size-6" : "size-4"} />
      </button>
      <button
        onClick={p.toggle}
        className={cn(
          "grid place-items-center rounded-full bg-brand-600 text-white shadow-pop transition-transform active:scale-95",
          big ? "size-16" : "size-10",
        )}
        aria-label={p.playing ? "Pausar" : "Reproducir"}
      >
        {p.buffering && p.playing ? (
          <Loader2 className={cn("animate-spin", big ? "size-7" : "size-5")} />
        ) : p.playing ? (
          <Pause className={big ? "size-7" : "size-5"} fill="currentColor" />
        ) : (
          <Play className={cn(big ? "size-7" : "size-5", "translate-x-px")} fill="currentColor" />
        )}
      </button>
      <button onClick={() => p.skip(15)} className={cn(btn, big ? "size-12" : "hidden size-9 sm:grid")} aria-label="Avanzar">
        <Redo2 className={big ? "size-6" : "size-4"} />
      </button>
      <button onClick={p.next} className={cn(btn, big ? "size-12" : "size-9")} aria-label="Siguiente">
        <SkipForward className={big ? "size-6" : "size-4"} />
      </button>
    </div>
  );
}

export function RateButton() {
  const p = useAudioPlayer();
  return (
    <button
      onClick={() => p.setRate(RATES[(RATES.indexOf(p.rate) + 1) % RATES.length] ?? 1)}
      className="h-8 min-w-12 rounded-full bg-surface-2 px-2.5 text-xs font-bold hover:bg-surface-3"
      aria-label="Velocidad de reproducción"
    >
      {p.rate}×
    </button>
  );
}

export function Transcript({ className }: { className?: string }) {
  const p = useAudioPlayer();
  const activeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [p.segment]);
  if (!p.track) return null;
  return (
    <div className={cn("space-y-3", className)}>
      {p.track.segments.map((seg, i) => {
        const active = i === p.segment;
        const sents = active && p.track!.engine === "browser" ? p.sentences(i) : null;
        return (
          <div
            key={i}
            ref={active ? activeRef : undefined}
            className={cn(
              "flex gap-3 rounded-2xl p-3 transition-colors",
              active ? "bg-brand-50 dark:bg-brand-500/10" : "cursor-pointer hover:bg-surface-2",
            )}
            onClick={() => !active && p.jumpTo(i)}
          >
            <SpeakerDot speaker={seg.speaker} />
            <div className="min-w-0 text-[0.95rem] leading-relaxed">
              {seg.title && <p className="mb-0.5 text-xs font-bold text-brand-600 uppercase">{seg.title}</p>}
              {sents ? (
                sents.map((s, j) => (
                  <span key={j} className={cn(j === p.sentence && p.playing ? "rounded bg-sun-200/70 text-fg dark:bg-sun-500/25" : active ? "text-fg" : "")}>
                    {s}{" "}
                  </span>
                ))
              ) : (
                <span className={active ? "text-fg" : "text-fg-muted"}>{seg.text}</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function MiniPlayer() {
  const p = useAudioPlayer();
  if (!p.track) return null;
  const t = p.track;
  const seg = t.segments[p.segment];
  const progress = t.segments.length ? ((p.segment + (p.segmentDuration ? p.offset / p.segmentDuration : 0)) / t.segments.length) * 100 : 0;

  if (p.expanded)
    return (
      <div className="fixed inset-0 z-50 flex flex-col bg-bg/95 backdrop-blur-xl animate-fade-in">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 pt-5">
          <button onClick={() => p.setExpanded(false)} className="grid size-10 place-items-center rounded-full hover:bg-surface-2" aria-label="Minimizar">
            <ChevronDown className="size-6" />
          </button>
          <p className="text-sm font-semibold text-fg-muted">{t.engine === "browser" ? "Voz del dispositivo" : "Audio-clase"}</p>
          <button onClick={p.close} className="grid size-10 place-items-center rounded-full hover:bg-surface-2" aria-label="Cerrar reproductor">
            <X className="size-5" />
          </button>
        </div>
        <div className="mx-auto w-full max-w-2xl px-5 pt-4 text-center">
          <h2 className="text-2xl font-extrabold">{t.title}</h2>
          {t.subtitle && <p className="text-fg-muted">{t.subtitle}</p>}
          {t.href && (
            <Link href={t.href} onClick={() => p.setExpanded(false)} className="mt-1 inline-block text-sm font-semibold text-brand-600">
              Ver documento
            </Link>
          )}
        </div>
        <div className="mx-auto w-full max-w-2xl flex-1 overflow-y-auto px-3 py-4">
          <Transcript />
        </div>
        <div className="safe-bottom mx-auto w-full max-w-2xl px-5 pb-6">
          <div className="mb-1 h-1.5 overflow-hidden rounded-full bg-surface-3">
            <div className="h-full rounded-full bg-brand-500 transition-[width]" style={{ width: `${progress}%` }} />
          </div>
          <div className="mb-3 flex justify-between text-xs text-fg-subtle">
            <span>
              Parte {p.segment + 1} de {t.segments.length}
            </span>
            {t.engine === "server" && p.segmentDuration > 0 && (
              <span>
                {formatDuration(p.offset)} / {formatDuration(p.segmentDuration)}
              </span>
            )}
          </div>
          <div className="flex items-center justify-between">
            <RateButton />
            <PlayerControls big />
            <span className="w-12" />
          </div>
          {p.error && <p className="mt-3 text-center text-sm text-coral-600">{p.error}</p>}
          {t.engine === "browser" && (
            <p className="mt-3 text-center text-xs text-fg-subtle">
              Usando la voz sintética de tu dispositivo. Con la pantalla bloqueada puede detenerse.
            </p>
          )}
        </div>
      </div>
    );

  return (
    <div className="fixed inset-x-2 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-[420px]">
      <div className="card overflow-hidden shadow-float animate-fade-up">
        <div className="h-1 bg-surface-3">
          <div className="h-full bg-brand-500 transition-[width]" style={{ width: `${progress}%` }} />
        </div>
        <div className="flex items-center gap-3 p-2.5 pl-3">
          <button
            onClick={() => p.setExpanded(true)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
            aria-label="Abrir reproductor"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-pink-100 text-pink-500 dark:bg-pink-500/15">
              <Headphones className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-sm font-bold">{t.title}</span>
              <span className="block truncate text-xs text-fg-subtle">
                {seg?.title ?? `Parte ${p.segment + 1} de ${t.segments.length}`}
              </span>
            </span>
          </button>
          <PlayerControls />
          <button onClick={p.close} className="grid size-8 place-items-center rounded-full text-fg-subtle hover:bg-surface-2" aria-label="Cerrar">
            <X className="size-4" />
          </button>
        </div>
        {p.error && <p className="px-3 pb-2 text-xs text-coral-600">{p.error}</p>}
      </div>
    </div>
  );
}
