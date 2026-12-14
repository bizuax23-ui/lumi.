import { Suspense } from "react";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/auth/session";
import { getOwnedDeck, mixedQueue, previewIntervals, studyQueue } from "@/server/services/flashcards";
import { PageSkeleton } from "@/components/shell/page";
import { StudySession } from "@/components/flashcards/study-session";

async function Study({ params }: { params: Promise<{ deckId: string }> }) {
  const user = await requireUser();
  const { deckId } = await params;
  const mixed = deckId === "todo";
  const deck = mixed ? null : await getOwnedDeck(user.id, deckId);
  if (!mixed && !deck) notFound();
  const queue = mixed ? await mixedQueue(user.id) : await studyQueue(deck!.id);
  const now = new Date();
  const cards = queue.map((c) => {
    const p = previewIntervals(c, now);
    return { id: c.id, front: c.front, back: c.back, state: c.state, previews: Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.toISOString()])) };
  });
  return <StudySession deckId={mixed ? "todo" : deck!.id} title={mixed ? "Repaso mezclado" : deck!.title} cards={cards} />;
}

export default function StudyPage(props: { params: Promise<{ deckId: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="detail" />}>
      <Study params={props.params} />
    </Suspense>
  );
}
