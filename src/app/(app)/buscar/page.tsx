import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { Search, FileText, Library, Users, Layers } from "lucide-react";
import { and, eq, ilike, or, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { searchLibrary, searchUsers } from "@/server/services/library";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { DocumentCard } from "@/components/documents/document-card";
import { EmptyState, SectionHeader } from "@/components/ui/primitives";
import { Avatar } from "@/components/ui/misc";
import { getLevelName } from "@/lib/subjects";
import { normalizeText } from "@/lib/utils";

export const metadata: Metadata = { title: "Buscar" };

async function Results({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requireUser();
  const { q = "" } = await searchParams;
  const term = q.trim().slice(0, 200);
  if (!term) return <EmptyState icon={<Search className="size-7" />} title="¿Qué quieres estudiar hoy?" description="Busca en tus apuntes, en la biblioteca de la comunidad y entre estudiantes." />;
  const db = await getDb();
  const norm = normalizeText(term);
  const like = `%${norm.replace(/[%_]/g, "")}%`;
  const [mine, library, users, decks] = await Promise.all([
    db
      .select()
      .from(schema.documents)
      .where(and(eq(schema.documents.ownerId, user.id), or(sql`${schema.documents.search} @@ websearch_to_tsquery('spanish', ${norm})`, ilike(schema.documents.searchText, like))))
      .orderBy(sql`ts_rank(${schema.documents.search}, websearch_to_tsquery('spanish', ${norm})) desc`)
      .limit(8),
    searchLibrary({ q: term, limit: 8 }),
    searchUsers(term, 6),
    db
      .select({ id: schema.decks.id, title: schema.decks.title })
      .from(schema.decks)
      .where(and(eq(schema.decks.ownerId, user.id), ilike(schema.decks.title, `%${term.replace(/[%_]/g, "")}%`)))
      .limit(6),
  ]);
  const nothing = !mine.length && !library.length && !users.length && !decks.length;
  if (nothing)
    return (
      <EmptyState
        icon={<Search className="size-7" />}
        title={`Nada para «${term}»`}
        description="Prueba con otra palabra, o pregúntaselo directamente al tutor."
        action={
          <Link href={`/tutor/nuevo?q=${encodeURIComponent(term)}`} className="font-semibold text-brand-600">
            Preguntar al tutor sobre «{term}» →
          </Link>
        }
      />
    );
  return (
    <div className="space-y-10">
      {mine.length > 0 && (
        <section>
          <SectionHeader icon={<FileText className="size-5 text-brand-500" />} title="En tus apuntes" />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {mine.map((d) => (
              <DocumentCard key={d.id} doc={d} />
            ))}
          </div>
        </section>
      )}
      {decks.length > 0 && (
        <section>
          <SectionHeader icon={<Layers className="size-5 text-brand-500" />} title="Tus mazos" />
          <div className="flex flex-wrap gap-2">
            {decks.map((d) => (
              <Link key={d.id} href={`/repaso/${d.id}`} className="card card-hover px-4 py-2.5 font-semibold">
                🗂️ {d.title}
              </Link>
            ))}
          </div>
        </section>
      )}
      {library.length > 0 && (
        <section>
          <SectionHeader icon={<Library className="size-5 text-brand-500" />} title="En la biblioteca" action={<Link href={`/biblioteca?q=${encodeURIComponent(term)}`} className="text-sm font-semibold text-brand-600">Ver todo</Link>} />
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {library.map((d) => (
              <DocumentCard key={d.id} doc={d} />
            ))}
          </div>
        </section>
      )}
      {users.length > 0 && (
        <section>
          <SectionHeader icon={<Users className="size-5 text-brand-500" />} title="Estudiantes" />
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {users.map((u) => (
              <Link key={u.id} href={`/u/${u.username}`} className="card card-hover flex items-center gap-3 p-3">
                <Avatar name={u.name} color={u.avatarColor} size={44} />
                <span>
                  <span className="block font-bold">{u.name}</span>
                  <span className="text-xs text-fg-subtle">
                    @{u.username} · {getLevelName(u.level)}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function SearchPage(props: { searchParams: Promise<{ q?: string }> }) {
  return (
    <>
      <PageHeader title="Buscar" />
      <Suspense fallback={<PageSkeleton />}>
        <Results searchParams={props.searchParams} />
      </Suspense>
    </>
  );
}
