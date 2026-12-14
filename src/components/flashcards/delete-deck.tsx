"use client";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteDeckAction } from "@/actions/flashcards";

export function DeleteDeckButton({ deckId }: { deckId: string }) {
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-coral-600"
      onClick={async () => {
        if (confirm("¿Eliminar el mazo y todo su progreso?")) await deleteDeckAction(deckId);
      }}
    >
      <Trash2 className="size-4" /> Eliminar mazo
    </Button>
  );
}
