"use client";
import * as React from "react";
import { MonitorPlay as Youtube, Loader2, ExternalLink, Clock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice, Badge } from "@/components/ui/primitives";
import { formatDuration } from "@/lib/utils";
import type { VideoRecommendation } from "@/lib/types";

export function VideoRecommendations({ documentId, topic, enabled }: { documentId?: string; topic?: string; enabled: boolean }) {
  const [state, setState] = React.useState<{ loading: boolean; results?: VideoRecommendation[]; error?: string; ranked?: string }>({ loading: false });
  const [playing, setPlaying] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setState({ loading: true });
    try {
      const res = await fetch("/api/videos/recommend", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ documentId: documentId ?? null, topic }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setState({ loading: false, results: data.results, ranked: data.ranked });
    } catch (e) {
      setState({ loading: false, error: e instanceof Error ? e.message : "Error" });
    }
  }, [documentId, topic]);

  if (!enabled)
    return (
      <Notice tone="pending" icon={<Youtube className="size-4" />} title="Recomendador de vídeos: pendiente de integración">
        Para buscar vídeos educativos que encajen con tus apuntes hace falta configurar YOUTUBE_API_KEY (YouTube Data API v3).
      </Notice>
    );
  if (!state.results && !state.loading && !state.error)
    return (
      <Button variant="secondary" onClick={load}>
        <Youtube className="size-4 text-coral-500" /> Buscar vídeos recomendados
      </Button>
    );
  if (state.loading)
    return (
      <p className="flex items-center gap-2 text-sm text-fg-muted">
        <Loader2 className="size-4 animate-spin" /> Buscando los vídeos que mejor encajan con tus apuntes…
      </p>
    );
  if (state.error) return <Notice tone="danger" title="No se pudieron cargar los vídeos" action={<Button size="sm" variant="secondary" onClick={load}>Reintentar</Button>}>{state.error}</Notice>;
  if (!state.results?.length) return <p className="text-sm text-fg-muted">No se han encontrado vídeos adecuados.</p>;
  return (
    <div className="space-y-3">
      {state.ranked === "ai" && (
        <Badge tone="brand">
          <Sparkles className="size-3" /> Seleccionados y explicados con IA
        </Badge>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        {state.results.map((v) => (
          <div key={v.videoId} className="card overflow-hidden">
            {playing === v.videoId ? (
              <iframe
                className="aspect-video w-full"
                src={`https://www.youtube-nocookie.com/embed/${v.videoId}?autoplay=1&rel=0`}
                title={v.title}
                allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            ) : (
              <button className="group relative block aspect-video w-full overflow-hidden bg-ink-900" onClick={() => setPlaying(v.videoId)} aria-label={`Ver ${v.title}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumbnail} alt="" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" loading="lazy" />
                <span className="absolute right-2 bottom-2 rounded-md bg-black/80 px-1.5 py-0.5 text-xs font-bold text-white">{formatDuration(v.durationSec)}</span>
              </button>
            )}
            <div className="space-y-1.5 p-4">
              <p className="line-clamp-2 font-bold">{v.title}</p>
              <p className="flex items-center gap-2 text-xs text-fg-subtle">
                {v.channel} <Clock className="size-3" /> {formatDuration(v.durationSec)}
              </p>
              <p className="rounded-xl bg-brand-50/70 px-3 py-2 text-sm text-brand-800 dark:bg-brand-500/10 dark:text-brand-100">💡 {v.reason}</p>
              <p className="line-clamp-2 text-xs text-fg-muted">{v.description}</p>
              <a href={v.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
                Abrir en YouTube <ExternalLink className="size-3" />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
