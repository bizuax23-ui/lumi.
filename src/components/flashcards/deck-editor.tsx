"use client";
import * as React from "react";
import { toast } from "sonner";
import { Plus, Trash2, Pencil, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/primitives";
import { addCardAction, deleteCardAction, updateCardAction } from "@/actions/flashcards";

export function AddCardForm({ deckId, autoFocus }: { deckId: string; autoFocus?: boolean }) {
  const [front, setFront] = React.useState("");
  const [back, setBack] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <form
      className="card grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto]"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const r = await addCardAction(deckId, front, back);
        setBusy(false);
        if ("error" in r) return toast.error(r.error);
        setFront("");
        setBack("");
        ref.current?.focus();
      }}
    >
      <Input ref={ref} autoFocus={autoFocus} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Anverso: pregunta o término" maxLength={500} />
      <Input value={back} onChange={(e) => setBack(e.target.value)} placeholder="Reverso: respuesta" maxLength={1500} />
      <Button type="submit" loading={busy} disabled={!front.trim() || !back.trim()}>
        <Plus className="size-4" /> Añadir
      </Button>
    </form>
  );
}

export function CardRowEditor({ card }: { card: { id: string; front: string; back: string; due: string; state: number } }) {
  const [editing, setEditing] = React.useState(false);
  const [front, setFront] = React.useState(card.front);
  const [back, setBack] = React.useState(card.back);
  if (editing)
    return (
      <div className="grid gap-2 px-4 py-3">
        <Input value={front} onChange={(e) => setFront(e.target.value)} />
        <Textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            <X className="size-4" /> Cancelar
          </Button>
          <Button
            size="sm"
            onClick={async () => {
              const r = await updateCardAction(card.id, front, back);
              if ("error" in r) return toast.error(r.error);
              setEditing(false);
            }}
          >
            <Check className="size-4" /> Guardar
          </Button>
        </div>
      </div>
    );
  return (
    <div className="group flex items-start gap-3 px-4 py-3">
      <div className="grid min-w-0 flex-1 gap-0.5 sm:grid-cols-2 sm:gap-4">
        <p className="font-semibold">{card.front}</p>
        <p className="text-sm text-fg-muted">{card.back}</p>
      </div>
      <div className="flex shrink-0 gap-1 opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100">
        <Button size="icon-sm" variant="ghost" aria-label="Editar" onClick={() => setEditing(true)}>
          <Pencil className="size-4" />
        </Button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="Eliminar"
          onClick={async () => {
            if (!confirm("¿Eliminar esta tarjeta?")) return;
            const r = await deleteCardAction(card.id);
            if ("error" in r) toast.error(r.error);
          }}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </div>
  );
}
