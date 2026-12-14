import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Play, ChevronLeft, FileText } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { deckCards, getOwnedDeck } from "@/server/services/flashcards";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { buttonClasses } from "@/components/ui/button";
import { StatPill } from "@/components/ui/misc";
import { AddCardForm, CardRowEditor } from "@/components/flashcards/deck-editor";
import { DeleteDeckButton } from "@/components/flashcards/delete-deck";
import { getSubject } from "@/lib/subjects";

async function Deck({ params, searchParams }: { params: Promise<{ deckId: string }>; searchParams: Promise<{ editar?: string }> }) {
  const user = await requireUser();
  const { deckId } = await params;
  const { editar } = await searchParams;
  const deck = await getOwnedDeck(user.id, deckId);
  if (!deck) notFound();
  const cards = await deckCards(deck.id);
  const now = Date.now();
  const due = cards.filter((c) => c.state !== 0 && c.due.getTime() <= now).length;
  const fresh = cards.filter((c) => c.state === 0).length;
  const learned = cards.filter((c) => c.stability >= 21).length;
  const s = getSubject(deck.subject);
  return (
    <>
      <Link href="/repaso" className="mb-3 inline-flex items-center gap-1 text-sm font-semibold text-fg-muted hover:text-fg">
        <ChevronLeft className="size-4" /> Repaso
      </Link>
      <PageHeader
        eyebrow={`${s.emoji} ${s.name}`}
        title={deck.title}
        actions={
          <>
            {deck.documentId && (
              <Link href={`/apuntes/${deck.documentId}`} className={buttonClasses("secondary")}>
                <FileText className="size-4" /> Apuntes
              </Link>
            )}
            {cards.length > 0 && (
              <Link href={`/repaso/${deck.id}/estudiar`} className={buttonClasses("gradient")}>
                <Play className="size-4 fill-current" /> Estudiar {due + Math.min(fresh, 15) > 0 ? `(${due + Math.min(fresh, 15)})` : ""}
              </Link>
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatPill icon="🗂️" value={cards.length} label="Tarjetas" />
        <StatPill icon="⏰" value={due} label="Pendientes" />
        <StatPill icon="✨" value={fresh} label="Nuevas" />
        <StatPill icon="🧠" value={learned} label="Consolidadas" />
      </div>
      <div className="space-y-3">
        <AddCardForm deckId={deck.id} autoFocus={editar === "1"} />
        {cards.length > 0 && (
          <div className="card divide-y divide-line overflow-hidden">
            {cards.map((c) => (
              <CardRowEditor key={c.id} card={{ id: c.id, front: c.front, back: c.back, due: c.due.toISOString(), state: c.state }} />
            ))}
          </div>
        )}
        <div className="pt-4">
          <DeleteDeckButton deckId={deck.id} />
        </div>
      </div>
    </>
  );
}

export default function DeckPage(props: { params: Promise<{ deckId: string }>; searchParams: Promise<{ editar?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <Deck {...props} />
    </Suspense>
  );
}
