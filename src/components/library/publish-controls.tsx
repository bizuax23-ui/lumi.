"use client";
import * as React from "react";
import { Globe2, ShieldCheck, Clock, EyeOff, ShieldAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/primitives";
import { publishAction, unpublishAction } from "@/actions/library";

export function PublishControls({ docId, visibility, moderation, note }: { docId: string; visibility: string; moderation: string; note: string }) {
  const [busy, setBusy] = React.useState(false);
  const [agree, setAgree] = React.useState(false);
  const isPublic = visibility === "public";

  const publish = async () => {
    setBusy(true);
    const r = await publishAction(docId);
    setBusy(false);
    if ("error" in r) return toast.error(r.error);
    const v = r.value as { status: string; message: string };
    if (v.status === "published") toast.success(v.message);
    else if (v.status === "pending") toast.info(v.message);
    else toast.error(v.message);
  };

  if (isPublic && moderation === "removed")
    return (
      <Notice tone="danger" icon={<ShieldAlert className="size-4" />} title="Retirado por moderación">
        {note || "Este documento no cumple las normas de la comunidad."}
      </Notice>
    );
  if (isPublic)
    return (
      <Notice
        tone={moderation === "pending" ? "warning" : "success"}
        icon={moderation === "pending" ? <Clock className="size-4" /> : <Globe2 className="size-4" />}
        title={moderation === "pending" ? "En revisión" : "Publicado en la biblioteca"}
        action={
          <Button size="sm" variant="secondary" loading={busy} onClick={async () => { setBusy(true); const r = await unpublishAction(docId); setBusy(false); if ("error" in r) toast.error(r.error); else toast.success("Ahora es privado"); }}>
            <EyeOff className="size-4" /> Hacer privado
          </Button>
        }
      >
        {moderation === "pending" ? `Un moderador lo revisará antes de mostrarlo. ${note ? `Motivo: ${note}` : ""}` : "Otros estudiantes pueden encontrarlo, guardarlo, valorarlo y comentarlo."}
      </Notice>
    );
  return (
    <div className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-mint-100 text-mint-600 dark:bg-mint-500/15">
        <ShieldCheck className="size-5" />
      </span>
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-bold">¿Compartes estos apuntes con la comunidad?</p>
        <label className="mt-1 flex items-start gap-2 text-fg-muted">
          <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-brand-600" />
          Son míos (o tengo permiso), no contienen datos personales ni material protegido, y acepto las normas de la comunidad.
        </label>
      </div>
      <Button variant="soft" disabled={!agree} loading={busy} onClick={publish}>
        <Globe2 className="size-4" /> Publicar
      </Button>
    </div>
  );
}
