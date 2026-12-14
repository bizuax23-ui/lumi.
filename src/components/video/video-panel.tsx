import Link from "next/link";
import { Clapperboard, ChevronRight, CheckCircle2 } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { listVideoLessons } from "@/server/services/video";
import { aiConfigured, env } from "@/server/env";
import { SectionHeader } from "@/components/ui/primitives";
import { VideoCreate } from "./video-create";
import { VideoRecommendations } from "./video-recommendations";

export async function VideoPanel({ documentId }: { documentId: string }) {
  const user = await requireUser();
  const lessons = await listVideoLessons(user.id, documentId);
  return (
    <div className="space-y-8">
      <section>
        <SectionHeader title="Vídeo-lección animada" subtitle="Escenas visuales con esquemas, fórmulas y preguntas, narradas y con subtítulos, creadas a partir de tus apuntes." />
        {lessons.length > 0 && (
          <div className="card mb-3 divide-y divide-line overflow-hidden">
            {lessons.map((l) => (
              <Link key={l.id} href={`/videos/${l.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-gradient text-white">
                  <Clapperboard className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{l.title}</span>
                  <span className="text-xs text-fg-subtle">{l.scenes.length} escenas</span>
                </span>
                {l.completed && <CheckCircle2 className="size-5 text-mint-500" />}
                <ChevronRight className="size-4 text-fg-subtle" />
              </Link>
            ))}
          </div>
        )}
        <VideoCreate documentId={documentId} aiReady={aiConfigured()} />
      </section>
      <section>
        <SectionHeader title="Vídeos recomendados" subtitle="Vídeos de YouTube que encajan con el contenido y el nivel de tus apuntes." />
        <VideoRecommendations documentId={documentId} enabled={!!env.youtubeApiKey} />
      </section>
    </div>
  );
}
