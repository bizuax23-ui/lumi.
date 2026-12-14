"use client";
import * as React from "react";
import { useActionState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/overlays";
import { Field, Input, Select } from "@/components/ui/primitives";
import { createDeckAction } from "@/actions/flashcards";
import { SUBJECTS } from "@/lib/subjects";

export function NewDeckDialog({ defaultSubject }: { defaultSubject: string }) {
  const [state, action, pending] = useActionState(createDeckAction, null);
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary">
          <Plus className="size-4" /> Nuevo mazo
        </Button>
      </DialogTrigger>
      <DialogContent title="Nuevo mazo de flashcards">
        <form action={action} className="space-y-4">
          <Field label="Título" htmlFor="nd-title" error={state?.error}>
            <Input id="nd-title" name="title" required minLength={2} maxLength={120} placeholder="Ej.: Verbos irregulares" />
          </Field>
          <Field label="Asignatura" htmlFor="nd-sub">
            <Select id="nd-sub" name="subject" defaultValue={defaultSubject}>
              {SUBJECTS.map((s) => (
                <option key={s.slug} value={s.slug}>
                  {s.emoji} {s.name}
                </option>
              ))}
            </Select>
          </Field>
          <Button type="submit" className="w-full" loading={pending}>
            Crear mazo
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
