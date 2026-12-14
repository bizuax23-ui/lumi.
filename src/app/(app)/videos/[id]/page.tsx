import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { getOwnedVideo } from "@/server/services/video";
import { serverTtsConfigured } from "@/server/env";
import { VideoPlayer } from "@/components/video/video-player";

async function Video({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const v = await getOwnedVideo(user.id, id);
  if (!v) notFound();
  return (
    <VideoPlayer
      video={{ id: v.id, title: v.title, scenes: v.scenes, progressScene: v.completed ? 0 : v.progressScene }}
      serverVoice={serverTtsConfigured()}
      backHref={v.documentId ? `/apuntes/${v.documentId}?tab=video` : "/herramientas"}
    />
  );
}

export default function VideoPage(props: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={<div className="fixed inset-0 z-50 bg-ink-950" />}>
      <Video params={props.params} />
    </Suspense>
  );
}
