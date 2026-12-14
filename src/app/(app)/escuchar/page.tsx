import { Suspense } from "react";
import type { Metadata } from "next";
import { Headphones } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { listTracks } from "@/server/services/audio";
import { aiConfigured, serverTtsConfigured } from "@/server/env";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { TrackCard } from "@/components/audio/track-card";
import { AudioCreate } from "@/components/audio/audio-create";
import { EmptyState, SectionHeader } from "@/components/ui/primitives";

export const metadata: Metadata = { title: "Escuchar" };

async function Listen({ searchParams }: { searchParams: Promise<{ play?: string }> }) {
  const user = await requireUser();
  const { play } = await searchParams;
  const tracks = await listTracks(user.id, { limit: 60 });
  const pending = tracks.filter((t) => !t.completed);
  const done = tracks.filter((t) => t.completed);
  return (
    <>
      <PageHeader eyebrow="Aprende escuchando" title="Escuchar" subtitle="Clases explicadas, pódcasts a dos voces y resúmenes en audio creados a partir de tus apuntes." />
      <div className="space-y-8">
        <section>
          <SectionHeader title="Pendientes de escuchar" />
          {pending.length ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {pending.map((t) => (
                <TrackCard key={t.id} track={{ ...t, href: t.documentId ? `/apuntes/${t.documentId}?tab=escuchar` : "/escuchar" }} autoPlay={play === t.id} />
              ))}
            </div>
          ) : (
            <EmptyState icon={<Headphones className="size-7" />} title="No tienes audios pendientes" description="Abre unos apuntes y pulsa «Escuchar explicación», o crea uno sobre cualquier tema aquí abajo." />
          )}
        </section>
        <section>
          <SectionHeader title="Crear un audio sobre un tema" />
          <AudioCreate aiReady={aiConfigured()} serverVoice={serverTtsConfigured()} withTopic />
        </section>
        {done.length > 0 && (
          <section>
            <SectionHeader title="Ya escuchados" />
            <div className="grid gap-3 lg:grid-cols-2">
              {done.map((t) => (
                <TrackCard key={t.id} track={{ ...t, href: t.documentId ? `/apuntes/${t.documentId}?tab=escuchar` : "/escuchar" }} />
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

export default function ListenPage(props: { searchParams: Promise<{ play?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <Listen searchParams={props.searchParams} />
    </Suspense>
  );
}
