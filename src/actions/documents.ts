"use server";
import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { deleteDocument } from "@/server/services/documents";
import { isLevel, isSubject } from "@/lib/subjects";

const Meta = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(2).max(140),
  description: z.string().trim().max(600).default(""),
  subject: z.string().refine(isSubject),
  level: z.string().refine(isLevel),
});

export async function updateDocumentAction(input: z.input<typeof Meta>) {
  const user = await requireUser();
  const parsed = Meta.safeParse(input);
  if (!parsed.success) return { error: "Revisa los datos del documento." };
  const { id, ...meta } = parsed.data;
  const db = await getDb();
  await db
    .update(schema.documents)
    .set({ ...meta, updatedAt: new Date() })
    .where(and(eq(schema.documents.id, id), eq(schema.documents.ownerId, user.id)));
  refresh();
  return { ok: true };
}

export async function deleteDocumentAction(id: string) {
  const user = await requireUser();
  if (!z.string().uuid().safeParse(id).success) return { error: "Documento no válido." };
  try {
    await deleteDocument(id, user.id);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo eliminar." };
  }
  redirect("/apuntes");
}
