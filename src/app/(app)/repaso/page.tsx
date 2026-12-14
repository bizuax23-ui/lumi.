import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Layers, Play, Plus, BrainCircuit } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { listDecks } from "@/server/services/flashcards";
import { weakConcepts } from "@/server/services/mastery";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { EmptyState, SectionHeader, ProgressBar, Badge } from "@/components/ui/primitives";
import { buttonClasses } from "@/components/ui/button";
import { NewDeckDialog } from "@/components/flashcards/new-deck";
import { getSubject } from "@/lib/subjects";

export const metadata: Metadata = { title: "Repaso" };

async function Review() {
  const user = await requireUser();
  const [decks, weak] = await Promise.all([listDecks(user.id), weakConcepts(user.id, 8)]);
  const due = decks.reduce((a, d) => a + d.due, 0);
  const fresh = decks.reduce((a, d) => a + d.fresh, 0);
  const firstDue = decks.find((d) => d.due > 0) ?? decks.find((d) => d.fresh > 0);
  return (
    <>
      <PageHeader
        eyebrow="Repetición espaciada"
        title="Repaso"
        subtitle="Lumi programa cada tarjeta justo antes de que la olvides (algoritmo FSRS). Pocos minutos al día y lo recordarás meses."
        actions={<NewDeckDialog defaultSubject={user.subjects?.[0] ?? "otros"} />}
      />
      <div className="mb-8 grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <div className="relative overflow-hidden rounded-3xl bg-brand-gradient p-6 text-white shadow-pop">
          <div className="absolute -right-10 -bottom-12 size-48 rounded-full bg-white/10" />
          <p className="text-sm font-semibold opacity-85">Para hoy</p>
          <p className="font-display text-5xl font-extrabold">{due}</p>
          <p className="opacity-90">tarjetas por repasar{fresh ? ` · ${fresh} nuevas` : ""}</p>
          {firstDue ? (
            <Link href={`/repaso/${firstDue.id}/estudiar`} className="relative mt-5 inline-flex h-11 items-center gap-2 rounded-2xl bg-white px-5 font-bold text-brand-700 shadow-lg transition-transform hover:scale-[1.02]">
              <Play className="size-4 fill-current" /> Empezar repaso
            </Link>
          ) : (
            <p className="relative mt-5 text-sm opacity-90">¡Todo al día! 🎉 Crea un mazo desde tus apuntes para empezar.</p>
          )}
        </div>
        <div className="card p-5">
          <p className="mb-3 flex items-center gap-2 font-bold">
            <BrainCircuit className="size-5 text-brand-500" /> Conceptos a reforzar
          </p>
          {weak.length === 0 ? (
            <p className="text-sm text-fg-muted">Cuando practiques, aquí verás los conceptos que aún no dominas.</p>
          ) : (
            <ul className="space-y-2.5">
              {weak.slice(0, 5).map((w) => (
                <li key={w.conceptKey}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="truncate font-semibold">{w.label}</span>
                    <span className="text-xs text-fg-subtle">{Math.round(w.pKnown * 100)}%</span>
                  </div>
                  <ProgressBar value={w.pKnown * 100} size="sm" tone={w.pKnown < 0.5 ? "coral" : "sun"} className="mt-1" />
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <SectionHeader title="Tus mazos" icon={<Layers className="size-5 text-brand-500" />} />
      {decks.length === 0 ? (
        <EmptyState
          icon={<Layers className="size-7" />}
          title="Aún no tienes mazos"
          description="Abre unos apuntes y pulsa «Estudiar con repaso espaciado» en la pestaña Flashcards, o crea un mazo a mano."
          action={
            <Link href="/apuntes" className={buttonClasses("gradient")}>
              Ir a mis apuntes
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {decks.map((d) => {
            const s = getSubject(d.subject);
            const pct = d.total ? Math.round((d.mastered / d.total) * 100) : 0;
            return (
              <Link key={d.id} href={`/repaso/${d.id}`} className="card card-hover flex flex-col gap-3 p-4">
                <div className="flex items-start gap-3">
                  <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: `color-mix(in oklab, ${s.color} 16%, var(--surface))` }}>
                    {s.emoji}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-2 leading-snug font-bold">{d.title}</p>
                    <p className="text-xs text-fg-subtle">{d.total} tarjetas · {d.source === "ai" ? "IA" : d.source === "local" ? "Análisis local" : "Manual"}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {d.due > 0 && <Badge tone="coral">{d.due} pendientes</Badge>}
                  {d.fresh > 0 && <Badge tone="sky">{d.fresh} nuevas</Badge>}
                  {d.due === 0 && d.fresh === 0 && <Badge tone="mint">Al día</Badge>}
                </div>
                <div>
                  <div className="mb-1 flex justify-between text-xs text-fg-subtle">
                    <span>Memoria a largo plazo</span>
                    <span>{pct}%</span>
                  </div>
                  <ProgressBar value={pct} size="sm" tone="mint" />
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Review />
    </Suspense>
  );
}
