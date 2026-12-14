"use client";
import * as React from "react";
import { Play, Pause, Headphones, Mic2, Users, Zap, CheckCircle2 } from "lucide-react";
import { useAudioPlayer } from "./player-provider";
import { ProgressBar } from "@/components/ui/primitives";
import { cn, formatDuration } from "@/lib/utils";
import type { AudioSegment } from "@/lib/types";

export type TrackData = {
  id: string;
  title: string;
  style: string;
  engine: string;
  voiceEngine: string;
  segments: AudioSegment[];
  durationSec: number;
  progressSegment: number;
  progressOffset: number;
  completed: boolean;
  href?: string;
  subtitle?: string;
};

const STYLE: Record<string, { label: string; icon: typeof Mic2; color: string }> = {
  clase: { label: "Clase explicada", icon: Mic2, color: "#7a52ff" },
  podcast: { label: "Pódcast a dos voces", icon: Users, color: "#ec4899" },
  resumen: { label: "Resumen en audio", icon: Zap, color: "#f59e0b" },
};

export function TrackCard({ track, autoPlay }: { track: TrackData; autoPlay?: boolean }) {
  const player = useAudioPlayer();
  const active = player.track?.id === track.id;
  const st = STYLE[track.style] ?? STYLE.clase;
  const pct = track.completed ? 100 : Math.round((track.progressSegment / Math.max(1, track.segments.length)) * 100);

  const play = React.useCallback(() => {
    if (active) return player.toggle();
    player.load(
      {
        id: track.id,
        title: track.title,
        subtitle: track.subtitle ?? st.label,
        engine: track.voiceEngine === "browser" ? "browser" : "server",
        segments: track.segments.map((s, i) => ({ speaker: s.speaker, title: s.title, text: s.text, audioUrl: track.voiceEngine === "browser" ? null : `/api/audio/${track.id}/${i}` })),
        startSegment: track.completed ? 0 : track.progressSegment,
        startOffset: track.completed ? 0 : track.progressOffset,
        href: track.href,
        persist: true,
      },
      true,
    );
  }, [active, player, track, st.label]);

  React.useEffect(() => {
    if (autoPlay) play();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={cn("card flex items-center gap-4 p-4 transition-shadow", active && "ring-2 ring-brand-400")}>
      <button
        onClick={play}
        className="relative grid size-14 shrink-0 place-items-center rounded-2xl text-white shadow-pop transition-transform active:scale-95"
        style={{ background: `linear-gradient(140deg, ${st.color}, color-mix(in oklab, ${st.color} 60%, #17152a))` }}
        aria-label={active && player.playing ? "Pausar" : "Reproducir"}
      >
        {active && player.playing ? <Pause className="size-6 fill-current" /> : <Play className="ml-0.5 size-6 fill-current" />}
      </button>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-bold" style={{ color: st.color }}>
          <st.icon className="size-3.5" /> {st.label}
          {track.engine === "local" && <span className="font-semibold text-fg-subtle">· lectura sin IA</span>}
        </p>
        <p className="truncate font-bold">{track.title}</p>
        <div className="mt-1.5 flex items-center gap-2">
          <ProgressBar value={pct} size="sm" className="flex-1" tone={track.completed ? "mint" : "brand"} />
          <span className="shrink-0 text-xs text-fg-subtle">
            {track.completed ? <CheckCircle2 className="size-4 text-mint-500" /> : `~${formatDuration(track.durationSec)}`}
          </span>
        </div>
      </div>
      <Headphones className="hidden size-5 text-fg-subtle sm:block" />
    </div>
  );
}
