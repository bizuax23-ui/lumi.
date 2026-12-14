import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { MessageCircle, Sparkles } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { listConversations, TUTOR_MODES } from "@/server/services/tutor";
import { listMyDocuments } from "@/server/services/documents";
import { weakConcepts } from "@/server/services/mastery";
import { aiConfigured } from "@/server/env";
import { PageSkeleton } from "@/components/shell/page";
import { Notice } from "@/components/ui/primitives";
import { Mascot } from "@/components/brand/logo";
import { TutorStart } from "@/components/tutor/tutor-start";
import { getSubject } from "@/lib/subjects";
import { timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Tutor IA" };

async function TutorHome({ searchParams }: { searchParams: Promise<{ doc?: string }> }) {
  const user = await requireUser();
  const { doc } = await searchParams;
  const [convs, docs, weak] = await Promise.all([listConversations(user.id, 30), listMyDocuments(user.id, 100), weakConcepts(user.id, 6)]);
  const ready = docs.filter((d) => d.status === "ready").map((d) => ({ id: d.id, title: d.title, subject: d.subject }));
  const modeOf = (id: string) => TUTOR_MODES.find((m) => m.id === id) ?? TUTOR_MODES[0];

  return (
    <div className="mx-auto max-w-4xl">
      <section className="relative mb-8 overflow-hidden rounded-[32px] bg-gradient-to-br from-brand-50 via-surface to-sky-50 p-6 sm:p-10 dark:from-brand-500/10 dark:via-surface dark:to-sky-500/5">
        <div className="pointer-events-none absolute -top-10 -right-10 hidden opacity-90 sm:block">
          <Mascot size={180} />
        </div>
        <p className="mb-2 flex items-center gap-1.5 text-sm font-bold text-brand-600 dark:text-brand-300">
          <Sparkles className="size-4" /> Tu profesor particular, 24/7
        </p>
        <h1 className="max-w-xl text-3xl leading-tight font-extrabold sm:text-4xl">¿Qué quieres entender hoy, {user.name.split(" ")[0]}?</h1>
        <p className="mt-2 mb-6 max-w-lg text-fg-muted">Te explico desde cero, paso a paso y con ejemplos. Si me das tus apuntes, me baso en ellos y te digo en qué página está cada cosa.</p>
        <TutorStart modes={TUTOR_MODES} docs={ready} initialDoc={doc && ready.some((d) => d.id === doc) ? doc : undefined} />
      </section>

      {!aiConfigured() && (
        <Notice tone="pending" title="Tutor IA pendiente de integración" className="mb-6">
          Este servidor no tiene configurada la IA (ANTHROPIC_API_KEY). Puedes abrir conversaciones y, si eliges apuntes, verás los fragmentos relevantes, pero las explicaciones del tutor necesitan la IA.
        </Notice>
      )}

      {weak.length > 0 && (
        <section className="mb-8">
          <h2 className="mb-3 text-lg font-extrabold">Conceptos para reforzar</h2>
          <div className="flex flex-wrap gap-2">
            {weak.map((w) => (
              <Link
                key={w.conceptKey}
                href={`/tutor/nuevo?mode=repaso&q=${encodeURIComponent(`Ayúdame a entender bien: ${w.label}`)}`}
                className="card card-hover flex items-center gap-2 px-3 py-2 text-sm font-semibold"
              >
                <span>{getSubject(w.subject).emoji}</span> {w.label}
                <span className="rounded-full bg-coral-100 px-1.5 text-xs text-coral-700 dark:bg-coral-500/15 dark:text-coral-300">{Math.round(w.pKnown * 100)}%</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-extrabold">Conversaciones recientes</h2>
        {convs.length === 0 ? (
          <div className="card flex items-center gap-4 p-5 text-fg-muted">
            <MessageCircle className="size-8 shrink-0 text-brand-400" />
            <p>Aquí aparecerán tus conversaciones. El tutor recuerda el contexto de cada una para que puedas retomarlas cuando quieras.</p>
          </div>
        ) : (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {convs.map((c) => {
              const m = modeOf(c.mode);
              const s = getSubject(c.subject);
              return (
                <Link key={c.id} href={`/tutor/${c.id}`} className="card card-hover flex items-center gap-3 p-3.5">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: c.subject ? s.soft : "var(--color-surface-2)" }}>
                    {c.subject ? s.emoji : m.emoji}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{c.title}</span>
                    <span className="block truncate text-xs text-fg-subtle">
                      {m.emoji} {m.label} · {c.messages} mensajes · {timeAgo(c.updatedAt)}
                      {c.documentIds.length ? " · 📄 con apuntes" : ""}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default function TutorPage(props: { searchParams: Promise<{ doc?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton variant="list" />}>
      <TutorHome {...props} />
    </Suspense>
  );
}
