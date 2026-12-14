import { Suspense } from "react";
import type { Metadata } from "next";
import { Library, Sparkles, Users, Bookmark, Flame } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { fromFollowing, recommendedFor, savedDocuments, searchLibrary } from "@/server/services/library";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { DocumentCard } from "@/components/documents/document-card";
import { EmptyState, SectionHeader } from "@/components/ui/primitives";
import { LibraryFilters } from "@/components/library/library-filters";
import { isLevel, isSubject } from "@/lib/subjects";

export const metadata: Metadata = { title: "Biblioteca" };

type SP = { q?: string; asignatura?: string; nivel?: string; orden?: string };

function Grid({ docs }: { docs: Awaited<ReturnType<typeof searchLibrary>> }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4">
      {docs.map((d) => (
        <DocumentCard key={d.id} doc={d} />
      ))}
    </div>
  );
}

async function Results({ searchParams }: { searchParams: Promise<SP> }) {
  const user = await requireUser();
  const sp = await searchParams;
  const subject = sp.asignatura && isSubject(sp.asignatura) ? sp.asignatura : undefined;
  const level = sp.nivel && isLevel(sp.nivel) ? sp.nivel : undefined;
  const sort = (["relevance", "recent", "rating", "popular"] as const).find((s) => s === sp.orden);
  const filtering = !!(sp.q || subject || level || sort);

  if (filtering) {
    const docs = await searchLibrary({ q: sp.q, subject, level, sort, limit: 48 });
    return (
      <section>
        <SectionHeader title={sp.q ? `Resultados para «${sp.q}»` : "Resultados"} subtitle={`${docs.length} apuntes`} />
        {docs.length ? <Grid docs={docs} /> : <EmptyState icon={<Library className="size-7" />} title="No hay resultados" description="Prueba con otras palabras o quita algún filtro. ¿Por qué no subes tú unos apuntes sobre esto?" />}
      </section>
    );
  }
  const [forYou, following, saved, popular, recent] = await Promise.all([
    recommendedFor(user, 8),
    fromFollowing(user.id, 8),
    savedDocuments(user.id, 8),
    searchLibrary({ sort: "popular", limit: 8 }),
    searchLibrary({ sort: "recent", limit: 8 }),
  ]);
  const empty = !forYou.length && !popular.length && !recent.length;
  return (
    <div className="space-y-10">
      {empty && <EmptyState icon={<Library className="size-7" />} title="La biblioteca está empezando" description="Sé de los primeros en compartir apuntes: abre unos apuntes tuyos y pulsa «Publicar»." />}
      {forYou.length > 0 && (
        <section>
          <SectionHeader icon={<Sparkles className="size-5 text-brand-500" />} title="Para ti" subtitle="Según tus asignaturas y tu nivel" />
          <Grid docs={forYou} />
        </section>
      )}
      {saved.length > 0 && (
        <section>
          <SectionHeader icon={<Bookmark className="size-5 text-brand-500" />} title="Guardados" />
          <Grid docs={saved} />
        </section>
      )}
      {following.length > 0 && (
        <section>
          <SectionHeader icon={<Users className="size-5 text-brand-500" />} title="De gente que sigues" />
          <Grid docs={following} />
        </section>
      )}
      {popular.length > 0 && (
        <section>
          <SectionHeader icon={<Flame className="size-5 text-coral-500" />} title="Los más populares" />
          <Grid docs={popular} />
        </section>
      )}
      {recent.length > 0 && (
        <section>
          <SectionHeader title="Recién publicados" />
          <Grid docs={recent} />
        </section>
      )}
    </div>
  );
}

export default function LibraryPage(props: { searchParams: Promise<SP> }) {
  return (
    <>
      <PageHeader eyebrow="Comunidad" title="Biblioteca" subtitle="Apuntes compartidos por estudiantes como tú, revisados por la comunidad. Ábrelos y estúdialos con todas las herramientas de Lumi." />
      <Suspense fallback={null}>
        <LibraryFilters />
      </Suspense>
      <Suspense fallback={<PageSkeleton />}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
