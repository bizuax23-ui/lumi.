import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Upload, Camera, ClipboardPaste } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { listMyDocuments } from "@/server/services/documents";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { DocumentCard } from "@/components/documents/document-card";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/primitives";
import { Mascot } from "@/components/brand/logo";
import { getSubject } from "@/lib/subjects";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Mis apuntes" };

async function MyDocuments({ searchParams }: { searchParams: Promise<{ asignatura?: string }> }) {
  const user = await requireUser();
  const { asignatura } = await searchParams;
  const docs = await listMyDocuments(user.id, 200);
  const subjects = [...new Set(docs.map((d) => d.subject))];
  const filtered = asignatura ? docs.filter((d) => d.subject === asignatura) : docs;

  return (
    <>
      <PageHeader
        eyebrow="Tu biblioteca personal"
        title="Mis apuntes"
        subtitle="Todo lo que subes se convierte en material de estudio: resúmenes, esquemas, preguntas, flashcards y clases en audio."
        actions={
          <Link href="/apuntes/nuevo" className={buttonClasses({ variant: "gradient" })}>
            <Upload className="size-4" /> Subir apuntes
          </Link>
        }
      />

      {docs.length === 0 ? (
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <EmptyState
            className="py-16"
            icon={<Mascot size={56} mood="wow" />}
            title="Aún no has subido apuntes"
            description="Sube un PDF, fotos de tu cuaderno, un Word o una presentación. Lumi los lee y te ayuda a entenderlos paso a paso."
            action={
              <Link href="/apuntes/nuevo" className={buttonClasses({ variant: "gradient", size: "lg" })}>
                <Upload className="size-4" /> Subir mis primeros apuntes
              </Link>
            }
          />
          <div className="grid gap-3">
            {[
              { icon: Upload, t: "Archivos", d: "PDF, Word, PowerPoint o texto. Hasta 25 MB.", tone: "bg-brand-50 text-brand-600 dark:bg-brand-500/15" },
              { icon: Camera, t: "Fotos del cuaderno", d: "Haz fotos con el móvil: hasta 20 páginas en un documento.", tone: "bg-mint-100 text-mint-600 dark:bg-mint-500/15" },
              { icon: ClipboardPaste, t: "Pegar texto", d: "Copia un tema de cualquier sitio y pégalo tal cual.", tone: "bg-sun-100 text-sun-600 dark:bg-sun-500/15" },
            ].map(({ icon: Icon, t, d, tone }) => (
              <Link key={t} href="/apuntes/nuevo" className="card card-hover flex items-center gap-4 p-4">
                <span className={cn("grid size-12 shrink-0 place-items-center rounded-2xl", tone)}>
                  <Icon className="size-5" />
                </span>
                <span>
                  <span className="block font-bold">{t}</span>
                  <span className="text-sm text-fg-muted">{d}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>
      ) : (
        <>
          {subjects.length > 1 && (
            <nav className="scrollbar-none -mx-1 mb-5 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Filtrar por asignatura">
              <Link
                href="/apuntes"
                className={cn(
                  "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                  !asignatura ? "border-transparent bg-ink-900 text-white dark:bg-white dark:text-ink-900" : "border-line bg-surface hover:bg-surface-2",
                )}
              >
                Todas · {docs.length}
              </Link>
              {subjects.map((slug) => {
                const s = getSubject(slug);
                const active = asignatura === slug;
                return (
                  <Link
                    key={slug}
                    href={`/apuntes?asignatura=${slug}`}
                    className={cn(
                      "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors",
                      active ? "border-transparent text-white" : "border-line bg-surface hover:bg-surface-2",
                    )}
                    style={active ? { background: s.color } : undefined}
                  >
                    {s.emoji} {s.name} · {docs.filter((d) => d.subject === slug).length}
                  </Link>
                );
              })}
            </nav>
          )}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
            {filtered.map((d, i) => (
              <DocumentCard key={d.id} doc={d} className="animate-fade-up" />
            ))}
          </div>
        </>
      )}
    </>
  );
}

export default function DocumentsPage(props: { searchParams: Promise<{ asignatura?: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <MyDocuments searchParams={props.searchParams} />
    </Suspense>
  );
}
