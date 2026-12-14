import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import type { Metadata } from "next";
import { ShieldCheck } from "lucide-react";
import { requireUser, isModerator } from "@/server/auth/session";
import { moderationQueue } from "@/server/services/library";
import { PageHeader, PageSkeleton } from "@/components/shell/page";
import { EmptyState, SectionHeader } from "@/components/ui/primitives";
import { ModDocActions, ModCommentActions, ModReportActions } from "@/components/library/mod-actions";
import { timeAgo } from "@/lib/utils";

export const metadata: Metadata = { title: "Moderación" };

async function Queue() {
  const user = await requireUser();
  if (!isModerator(user)) redirect("/inicio");
  const { pendingDocs, openReports, pendingComments } = await moderationQueue();
  const empty = !pendingDocs.length && !openReports.length && !pendingComments.length;
  return (
    <div className="space-y-8">
      {empty && <EmptyState icon={<ShieldCheck className="size-7" />} title="Todo en orden" description="No hay contenido pendiente de revisión." />}
      {pendingDocs.length > 0 && (
        <section>
          <SectionHeader title={`Apuntes en revisión (${pendingDocs.length})`} />
          <div className="card divide-y divide-line">
            {pendingDocs.map((d) => (
              <div key={d.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <Link href={`/apuntes/${d.id}`} className="font-bold hover:underline">
                    {d.title}
                  </Link>
                  <p className="text-xs text-fg-subtle">@{d.username}</p>
                  {d.note && <p className="mt-1 text-sm text-coral-600">{d.note}</p>}
                </div>
                <ModDocActions docId={d.id} />
              </div>
            ))}
          </div>
        </section>
      )}
      {openReports.length > 0 && (
        <section>
          <SectionHeader title={`Denuncias abiertas (${openReports.length})`} />
          <div className="card divide-y divide-line">
            {openReports.map((r) => (
              <div key={r.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 text-sm">
                  <p>
                    <b>{r.reason}</b> · {r.targetType === "document" ? <Link className="text-brand-600 hover:underline" href={`/apuntes/${r.targetId}`}>ver documento</Link> : r.targetType} · por @{r.reporter} ·{" "}
                    <span suppressHydrationWarning>{timeAgo(r.createdAt)}</span>
                  </p>
                  {r.details && <p className="text-fg-muted">{r.details}</p>}
                </div>
                <ModReportActions reportId={r.id} targetType={r.targetType} targetId={r.targetId} />
              </div>
            ))}
          </div>
        </section>
      )}
      {pendingComments.length > 0 && (
        <section>
          <SectionHeader title={`Comentarios en revisión (${pendingComments.length})`} />
          <div className="card divide-y divide-line">
            {pendingComments.map((c) => (
              <div key={c.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center">
                <p className="min-w-0 flex-1 text-sm">
                  <b>@{c.username}:</b> {c.body}
                </p>
                <ModCommentActions commentId={c.id} />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function ModerationPage() {
  return (
    <>
      <PageHeader eyebrow="Equipo" title="Moderación" subtitle="Revisa publicaciones marcadas por los filtros automáticos (contenido, datos personales, posible plagio) y las denuncias de la comunidad." />
      <Suspense fallback={<PageSkeleton variant="list" />}>
        <Queue />
      </Suspense>
    </>
  );
}
