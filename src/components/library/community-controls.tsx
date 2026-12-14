"use client";
import * as React from "react";
import Link from "next/link";
import { Bookmark, Star, Flag, MessageCircle, Eye, Trash2, UserPlus, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { Textarea, Select, Field } from "@/components/ui/primitives";
import { Dialog, DialogContent } from "@/components/ui/overlays";
import { commentAction, deleteCommentAction, followAction, rateAction, reportAction, toggleSaveAction } from "@/actions/library";
import { cn, timeAgo } from "@/lib/utils";

type Comment = { id: string; body: string; createdAt: string; userId: string; name: string; username: string; color: string };

export function ReportDialog({ open, onOpenChange, targetType, targetId }: { open: boolean; onOpenChange: (o: boolean) => void; targetType: "document" | "comment" | "user"; targetId: string }) {
  const [reason, setReason] = React.useState("inapropiado");
  const [details, setDetails] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Denunciar contenido" description="El equipo de moderación lo revisará. Las denuncias son anónimas para el autor.">
        <div className="space-y-4">
          <Field label="Motivo" htmlFor="rp-reason">
            <Select id="rp-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              <option value="inapropiado">Contenido inapropiado u ofensivo</option>
              <option value="copia">Copia / plagio de otro autor</option>
              <option value="erroneo">Información falsa o engañosa</option>
              <option value="datos">Datos personales</option>
              <option value="spam">Spam o publicidad</option>
              <option value="otro">Otro</option>
            </Select>
          </Field>
          <Field label="Detalles (opcional)" htmlFor="rp-details">
            <Textarea id="rp-details" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} />
          </Field>
          <Button
            className="w-full"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              const r = await reportAction(targetType, targetId, reason, details);
              setBusy(false);
              if ("error" in r) return toast.error(r.error);
              toast.success("Gracias. Lo revisaremos pronto.");
              onOpenChange(false);
            }}
          >
            Enviar denuncia
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function CommunityControls(props: {
  docId: string;
  ownerId: string;
  author: { name: string; username: string; color: string };
  stats: { ratingAvg: number; ratingCount: number; saveCount: number; viewCount: number };
  saved: boolean;
  myRating: number;
  following: boolean;
  isOwner: boolean;
  isMod: boolean;
  meId: string;
  comments: Comment[];
}) {
  const [saved, setSaved] = React.useState(props.saved);
  const [rating, setRating] = React.useState(props.myRating);
  const [hover, setHover] = React.useState(0);
  const [following, setFollowing] = React.useState(props.following);
  const [report, setReport] = React.useState(false);
  const [showComments, setShowComments] = React.useState(false);
  const [body, setBody] = React.useState("");
  const [sending, setSending] = React.useState(false);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link href={`/u/${props.author.username}`} className="flex items-center gap-2">
          <Avatar name={props.author.name} color={props.author.color} size={34} />
          <span className="text-sm leading-tight">
            <span className="block font-bold">{props.author.name}</span>
            <span className="text-xs text-fg-subtle">@{props.author.username}</span>
          </span>
        </Link>
        {!props.isOwner && (
          <Button
            size="sm"
            variant={following ? "secondary" : "soft"}
            onClick={async () => {
              const r = await followAction(props.ownerId);
              if ("error" in r) return toast.error(r.error);
              setFollowing(r.value as boolean);
            }}
          >
            {following ? <UserCheck className="size-4" /> : <UserPlus className="size-4" />} {following ? "Siguiendo" : "Seguir"}
          </Button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-3 text-sm text-fg-muted">
          <span className="flex items-center gap-1">
            <Star className="size-4 fill-sun-400 text-sun-400" /> {props.stats.ratingCount ? props.stats.ratingAvg.toFixed(1) : "–"} ({props.stats.ratingCount})
          </span>
          <span className="flex items-center gap-1">
            <Bookmark className="size-4" /> {props.stats.saveCount}
          </span>
          <span className="flex items-center gap-1">
            <Eye className="size-4" /> {props.stats.viewCount}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!props.isOwner && (
          <>
            <Button
              size="sm"
              variant={saved ? "primary" : "secondary"}
              onClick={async () => {
                const r = await toggleSaveAction(props.docId);
                if ("error" in r) return toast.error(r.error);
                setSaved(r.value as boolean);
                toast.success(r.value ? "Guardado en tu biblioteca" : "Quitado de guardados");
              }}
            >
              <Bookmark className={cn("size-4", saved && "fill-current")} /> {saved ? "Guardado" : "Guardar"}
            </Button>
            <div className="flex items-center rounded-xl border border-line bg-surface px-2 py-1" onMouseLeave={() => setHover(0)} aria-label="Valorar">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  aria-label={`${n} estrellas`}
                  onMouseEnter={() => setHover(n)}
                  onClick={async () => {
                    const r = await rateAction(props.docId, n);
                    if ("error" in r) return toast.error(r.error);
                    setRating(n);
                    toast.success("¡Gracias por valorar!");
                  }}
                  className="p-0.5"
                >
                  <Star className={cn("size-5 transition-colors", (hover || rating) >= n ? "fill-sun-400 text-sun-400" : "text-ink-300")} />
                </button>
              ))}
            </div>
          </>
        )}
        <Button size="sm" variant="ghost" onClick={() => setShowComments((s) => !s)}>
          <MessageCircle className="size-4" /> Comentarios ({props.comments.length})
        </Button>
        {!props.isOwner && (
          <Button size="sm" variant="ghost" className="text-fg-subtle" onClick={() => setReport(true)}>
            <Flag className="size-4" /> Denunciar
          </Button>
        )}
      </div>
      {showComments && (
        <div className="space-y-3 rounded-2xl bg-surface-2 p-3">
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setSending(true);
              const r = await commentAction(props.docId, body);
              setSending(false);
              if ("error" in r) return toast.error(r.error);
              setBody("");
              if (r.value === "pending") toast.info("Tu comentario se revisará antes de mostrarse.");
            }}
          >
            <Textarea rows={1} value={body} onChange={(e) => setBody(e.target.value)} maxLength={1500} placeholder="Escribe un comentario amable y útil…" className="min-h-0 flex-1 bg-surface" />
            <Button type="submit" size="sm" loading={sending} disabled={body.trim().length < 2} className="self-end">
              Enviar
            </Button>
          </form>
          {props.comments.length === 0 && <p className="px-1 text-sm text-fg-muted">Aún no hay comentarios. ¡Sé el primero!</p>}
          {props.comments.map((c) => (
            <div key={c.id} className="flex gap-2.5 px-1">
              <Avatar name={c.name} color={c.color} size={30} />
              <div className="min-w-0 flex-1">
                <p className="text-xs">
                  <Link href={`/u/${c.username}`} className="font-bold">
                    {c.name}
                  </Link>{" "}
                  <span className="text-fg-subtle" suppressHydrationWarning>· {timeAgo(c.createdAt)}</span>
                </p>
                <p className="text-sm whitespace-pre-wrap">{c.body}</p>
              </div>
              {(c.userId === props.meId || props.isMod) && (
                <button className="self-start p-1 text-fg-subtle hover:text-coral-500" aria-label="Eliminar comentario" onClick={async () => { const r = await deleteCommentAction(c.id); if ("error" in r) toast.error(r.error); }}>
                  <Trash2 className="size-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
      <ReportDialog open={report} onOpenChange={setReport} targetType="document" targetId={props.docId} />
    </div>
  );
}
