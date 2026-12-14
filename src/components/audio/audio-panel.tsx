import { requireUser } from "@/server/auth/session";
import { listTracks } from "@/server/services/audio";
import { aiConfigured, serverTtsConfigured } from "@/server/env";
import { AudioCreate } from "./audio-create";
import { TrackCard } from "./track-card";
import { SectionHeader } from "@/components/ui/primitives";

export async function AudioPanel({ documentId, play }: { documentId: string; play?: string }) {
  const user = await requireUser();
  const tracks = await listTracks(user.id, { documentId });
  return (
    <div className="space-y-6">
      {tracks.length > 0 && (
        <section>
          <SectionHeader title="Tus audios de estos apuntes" />
          <div className="grid gap-3 lg:grid-cols-2">
            {tracks.map((t) => (
              <TrackCard key={t.id} track={{ ...t, href: `/apuntes/${documentId}?tab=escuchar` }} autoPlay={play === t.id} />
            ))}
          </div>
        </section>
      )}
      <section>
        <SectionHeader title="Escuchar una explicación" subtitle="Elige el formato. Ideal para el autobús, el gimnasio o repasar antes de dormir." />
        <AudioCreate documentId={documentId} aiReady={aiConfigured()} serverVoice={serverTtsConfigured()} />
      </section>
    </div>
  );
}
