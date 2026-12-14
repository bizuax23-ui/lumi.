import { Suspense } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { Settings } from "lucide-react";
import { requireUser } from "@/server/auth/session";
import { getPublicProfile } from "@/server/services/library";
import { PageSkeleton } from "@/components/shell/page";
import { Avatar, SubjectChip } from "@/components/ui/misc";
import { DocumentCard } from "@/components/documents/document-card";
import { EmptyState } from "@/components/ui/primitives";
import { buttonClasses } from "@/components/ui/button";
import { FollowButton } from "@/components/library/follow-button";
import { getLevelName } from "@/lib/subjects";

async function Profile({ params }: { params: Promise<{ username: string }> }) {
  const me = await requireUser();
  const { username } = await params;
  const p = await getPublicProfile(decodeURIComponent(username), me.id);
  if (!p) notFound();
  const level = Math.floor(Math.sqrt(p.user.xp / 50)) + 1;
  return (
    <>
      <div className="card relative mb-8 overflow-hidden">
        <div className="h-28 bg-brand-gradient sm:h-36" />
        <div className="px-5 pb-5 sm:px-8">
          <div className="-mt-12 flex flex-wrap items-end gap-4">
            <Avatar name={p.user.name} color={p.user.avatarColor} size={96} ring />
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="text-2xl font-extrabold">{p.user.name}</h1>
              <p className="text-sm text-fg-muted">
                @{p.user.username} · {getLevelName(p.user.level)} · Nivel {level}
              </p>
            </div>
            {p.isMe ? (
              <Link href="/ajustes" className={buttonClasses("secondary", "sm")}>
                <Settings className="size-4" /> Editar perfil
              </Link>
            ) : (
              <FollowButton userId={p.user.id} initial={p.isFollowing} />
            )}
          </div>
          {p.user.bio && <p className="mt-4 max-w-2xl">{p.user.bio}</p>}
          <div className="mt-4 flex flex-wrap gap-5 text-sm">
            <span>
              <b>{p.docs.length}</b> <span className="text-fg-muted">apuntes</span>
            </span>
            <span>
              <b>{p.followers}</b> <span className="text-fg-muted">seguidores</span>
            </span>
            <span>
              <b>{p.following}</b> <span className="text-fg-muted">siguiendo</span>
            </span>
            <span>
              <b>{p.user.xp}</b> <span className="text-fg-muted">XP</span>
            </span>
          </div>
          {p.user.subjects?.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {p.user.subjects.map((s) => (
                <SubjectChip key={s} subject={s} />
              ))}
            </div>
          ) : null}
        </div>
      </div>
      <h2 className="mb-3 text-lg font-bold">Apuntes publicados</h2>
      {p.docs.length ? (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {p.docs.map((d) => (
            <DocumentCard key={d.id} doc={d} />
          ))}
        </div>
      ) : (
        <EmptyState title="Todavía no ha publicado apuntes" />
      )}
    </>
  );
}

export default function ProfilePage(props: { params: Promise<{ username: string }> }) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <Profile params={props.params} />
    </Suspense>
  );
}
