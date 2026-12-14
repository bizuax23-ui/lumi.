import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { getAnalysis, getDocumentPages, getReadableDocument } from "@/server/services/documents";
import { getMaterials } from "@/server/services/materials";
import { aiConfigured } from "@/server/env";
import { PageSkeleton } from "@/components/shell/page";
import { Skeleton } from "@/components/ui/primitives";
import { DocumentWorkspace, type MaterialState } from "@/components/documents/workspace";
import { PracticePanel } from "@/components/quiz/practice-panel";
import { AudioPanel } from "@/components/audio/audio-panel";
import { VideoPanel } from "@/components/video/video-panel";
import { PublishPanel } from "@/components/library/publish-panel";
import { CommunityBar } from "@/components/library/community-bar";
import { recordView } from "@/server/services/library";
import { AI_MATERIALS, type AIMaterialKind } from "@/lib/material-schemas";

export const metadata: Metadata = { title: "Apuntes" };

const panelFallback = <Skeleton className="h-64 rounded-3xl" />;

async function Workspace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; play?: string }> }) {
  const user = await requireUser();
  const { id } = await params;
  const { tab, play } = await searchParams;
  const doc = await getReadableDocument(id, user.id);
  if (!doc) notFound();
  const isOwner = doc.ownerId === user.id;
  const [analysis, materials, pages] = await Promise.all([getAnalysis(doc.id), getMaterials(doc.id), getDocumentPages(doc.id)]);
  if (!isOwner) await recordView(doc.id, user.id);

  const mats: Partial<Record<AIMaterialKind, MaterialState>> = {};
  for (const m of materials)
    if ((AI_MATERIALS as readonly string[]).includes(m.kind))
      mats[m.kind as AIMaterialKind] = { status: m.status, engine: m.engine, content: m.content, error: m.error, updatedAt: m.updatedAt.toISOString() };

  return (
    <DocumentWorkspace
      doc={{
        id: doc.id,
        title: doc.title,
        description: doc.description,
        subject: doc.subject,
        level: doc.level,
        kind: doc.kind,
        status: doc.status,
        statusDetail: doc.statusDetail,
        extraction: doc.extraction,
        pageCount: doc.pageCount,
        wordCount: doc.wordCount,
        sizeBytes: doc.sizeBytes,
        fileCount: (doc.storageKey ?? "").split(",").filter(Boolean).length,
        visibility: doc.visibility,
        moderation: doc.moderation,
      }}
      analysis={analysis}
      materials={mats}
      pages={pages}
      isOwner={isOwner}
      aiReady={aiConfigured()}
      initialTab={tab}
      panels={{
        practice: (
          <Suspense fallback={panelFallback}>
            <PracticePanel documentId={doc.id} subject={doc.subject} />
          </Suspense>
        ),
        audio: (
          <Suspense fallback={panelFallback}>
            <AudioPanel documentId={doc.id} play={play} />
          </Suspense>
        ),
        video: (
          <Suspense fallback={panelFallback}>
            <VideoPanel documentId={doc.id} />
          </Suspense>
        ),
        publish: doc.status === "ready" ? (
          <Suspense fallback={null}>
            <PublishPanel documentId={doc.id} />
          </Suspense>
        ) : undefined,
      }}
      communityBar={
        doc.visibility === "public" ? (
          <Suspense fallback={<Skeleton className="h-10 w-full rounded-2xl" />}>
            <CommunityBar documentId={doc.id} />
          </Suspense>
        ) : undefined
      }
    />
  );
}

export default function DocumentPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ tab?: string; play?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Workspace {...props} />
    </Suspense>
  );
}
