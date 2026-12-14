"use client";
import { toast } from "sonner";
import { Check, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { moderateCommentAction, moderateDocumentAction, resolveReportAction } from "@/actions/library";

const done = (r: { error?: string }) => (r.error ? toast.error(r.error) : toast.success("Hecho"));

export function ModDocActions({ docId }: { docId: string }) {
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="soft" onClick={async () => done(await moderateDocumentAction(docId, "approve"))}>
        <Check className="size-4" /> Aprobar
      </Button>
      <Button size="sm" variant="danger" onClick={async () => done(await moderateDocumentAction(docId, "remove", prompt("Motivo para el autor:") ?? ""))}>
        <Trash2 className="size-4" /> Retirar
      </Button>
    </div>
  );
}

export function ModCommentActions({ commentId }: { commentId: string }) {
  return (
    <div className="flex gap-2">
      <Button size="sm" variant="soft" onClick={async () => done(await moderateCommentAction(commentId, "approve"))}>
        <Check className="size-4" /> Aprobar
      </Button>
      <Button size="sm" variant="danger" onClick={async () => done(await moderateCommentAction(commentId, "remove"))}>
        <Trash2 className="size-4" /> Retirar
      </Button>
    </div>
  );
}

export function ModReportActions({ reportId, targetType, targetId }: { reportId: string; targetType: string; targetId: string }) {
  return (
    <div className="flex gap-2">
      {targetType === "document" && (
        <Button
          size="sm"
          variant="danger"
          onClick={async () => {
            const r = await moderateDocumentAction(targetId, "remove", "Retirado tras denuncia");
            if (r.error) return toast.error(r.error);
            done(await resolveReportAction(reportId, "resolved", "Contenido retirado"));
          }}
        >
          <Trash2 className="size-4" /> Retirar
        </Button>
      )}
      <Button size="sm" variant="secondary" onClick={async () => done(await resolveReportAction(reportId, "dismissed"))}>
        <X className="size-4" /> Descartar
      </Button>
    </div>
  );
}
