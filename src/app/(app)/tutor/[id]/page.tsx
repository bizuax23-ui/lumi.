import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { requireUser } from "@/server/auth/session";
import { conversationDocuments, conversationMessages, getOwnedConversation, TUTOR_MODES } from "@/server/services/tutor";
import { listMyDocuments } from "@/server/services/documents";
import { aiConfigured } from "@/server/env";
import { PageSkeleton } from "@/components/shell/page";
import { TutorChat, type ChatMessage } from "@/components/tutor/tutor-chat";
import type { TutorMode } from "@/lib/types";

export const metadata: Metadata = { title: "Tutor IA" };

async function Conversation({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const [{ id }, { q }] = await Promise.all([params, searchParams]);
  const conv = await getOwnedConversation(user.id, id);
  if (!conv) notFound();
  const [rows, docs, mine] = await Promise.all([conversationMessages(conv.id), conversationDocuments(conv, user.id), listMyDocuments(user.id, 100)]);

  const messages: ChatMessage[] = rows.map((r) => ({
    id: r.id,
    role: r.role,
    content: r.content,
    images: r.attachments.length ? r.attachments.map(() => "") : undefined,
    meta: {
      engine: (r.meta as { engine?: string }).engine,
      error: (r.meta as { error?: string }).error,
      quizAnswered: (r.meta as { quizAnswered?: Record<string, { choice: number; correct: boolean }> }).quizAnswered,
    },
  }));

  return (
    <TutorChat
      key={conv.id}
      conversation={{ id: conv.id, title: conv.title, mode: conv.mode as TutorMode, subject: conv.subject }}
      initialMessages={messages}
      modes={TUTOR_MODES}
      docs={docs.map((d) => ({ id: d.id, title: d.title, subject: d.subject, kind: d.kind }))}
      myDocs={mine.filter((d) => d.status === "ready").map((d) => ({ id: d.id, title: d.title, subject: d.subject }))}
      aiReady={aiConfigured()}
      initialQuestion={q}
      userName={user.name}
    />
  );
}

export default function ConversationPage(props: { params: Promise<{ id: string }>; searchParams: Promise<{ q?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="chat" />}>
      <Conversation {...props} />
    </Suspense>
  );
}
