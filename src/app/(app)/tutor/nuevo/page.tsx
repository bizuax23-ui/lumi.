import { Suspense } from "react";
import { redirect } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { createConversation, TUTOR_MODES } from "@/server/services/tutor";
import { PageSkeleton } from "@/components/shell/page";
import type { TutorMode } from "@/lib/types";

/**
 * Deep link used across the app (workspace "Preguntar al tutor", weak concepts, quiz review…):
 * /tutor/nuevo?doc=<id>&mode=<mode>&q=<question>. Creating the conversation on GET is acceptable here:
 * it only creates an empty, private conversation for the signed-in user.
 */
async function Create({ searchParams }: { searchParams: Promise<{ doc?: string; mode?: string; q?: string; subject?: string }> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const mode = TUTOR_MODES.some((m) => m.id === sp.mode) ? (sp.mode as TutorMode) : undefined;
  const id = await createConversation(user, {
    documentId: sp.doc && /^[0-9a-f-]{36}$/i.test(sp.doc) ? sp.doc : null,
    mode,
    subject: sp.subject?.slice(0, 40),
  });
  redirect(`/tutor/${id}${sp.q ? `?q=${encodeURIComponent(sp.q.slice(0, 2000))}` : ""}`);
  return null;
}

export default function NewConversationPage(props: { searchParams: Promise<{ doc?: string; mode?: string; q?: string; subject?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="chat" />}>
      <Create {...props} />
    </Suspense>
  );
}
