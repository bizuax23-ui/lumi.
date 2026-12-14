"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { createDeckFromDocument, getOwnedDeck, reviewCard } from "@/server/services/flashcards";
import { isSubject } from "@/lib/subjects";
import type { Grade } from "ts-fsrs";

const uuid = z.string().uuid();

export async function createDeckFromDocumentAction(docId: string, source: "ai" | "local") {
  const user = await requireUser();
  if (!uuid.safeParse(docId).success || !["ai", "local"].includes(source)) return { error: "Datos no válidos." };
  try {
    return await createDeckFromDocument(user.id, docId, source);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo crear el mazo." };
  }
}

export async function createDeckAction(_: unknown, form: FormData) {
  const user = await requireUser();
  const parsed = z
    .object({ title: z.string().trim().min(2).max(120), subject: z.string().refine(isSubject) })
    .safeParse({ title: form.get("title"), subject: form.get("subject") });
  if (!parsed.success) return { error: "Ponle un título y elige asignatura." };
  const db = await getDb();
  const [deck] = await db
    .insert(schema.decks)
    .values({ ownerId: user.id, title: parsed.data.title, subject: parsed.data.subject, source: "manual" })
    .returning({ id: schema.decks.id });
  redirect(`/repaso/${deck.id}?editar=1`);
}

export async function addCardAction(deckId: string, front: string, back: string, concept = "") {
  const user = await requireUser();
  const deck = await getOwnedDeck(user.id, deckId);
  if (!deck) return { error: "Mazo no encontrado." };
  const f = front.trim().slice(0, 500);
  const b = back.trim().slice(0, 1500);
  if (!f || !b) return { error: "Escribe el anverso y el reverso." };
  const db = await getDb();
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${schema.cards.ord}), -1)`.mapWith(Number) })
    .from(schema.cards)
    .where(eq(schema.cards.deckId, deckId));
  await db.insert(schema.cards).values({ deckId, front: f, back: b, concept: concept.trim().slice(0, 120) || f.slice(0, 80), ord: max + 1 });
  refresh();
  return { ok: true };
}

export async function updateCardAction(cardId: string, front: string, back: string) {
  const user = await requireUser();
  if (!uuid.safeParse(cardId).success) return { error: "Tarjeta no válida." };
  const db = await getDb();
  await db
    .update(schema.cards)
    .set({ front: front.trim().slice(0, 500), back: back.trim().slice(0, 1500) })
    .where(
      and(
        eq(schema.cards.id, cardId),
        sql`${schema.cards.deckId} in (select id from decks where owner_id = ${user.id})`,
      ),
    );
  refresh();
  return { ok: true };
}

export async function deleteCardAction(cardId: string) {
  const user = await requireUser();
  if (!uuid.safeParse(cardId).success) return { error: "Tarjeta no válida." };
  const db = await getDb();
  await db
    .delete(schema.cards)
    .where(and(eq(schema.cards.id, cardId), sql`${schema.cards.deckId} in (select id from decks where owner_id = ${user.id})`));
  refresh();
  return { ok: true };
}

export async function deleteDeckAction(deckId: string) {
  const user = await requireUser();
  if (!uuid.safeParse(deckId).success) return { error: "Mazo no válido." };
  const db = await getDb();
  await db.delete(schema.decks).where(and(eq(schema.decks.id, deckId), eq(schema.decks.ownerId, user.id)));
  redirect("/repaso");
}

export async function reviewCardAction(cardId: string, rating: number) {
  const user = await requireUser();
  if (!uuid.safeParse(cardId).success || ![1, 2, 3, 4].includes(rating)) return { error: "Datos no válidos." };
  try {
    const r = await reviewCard(user.id, cardId, rating as Grade);
    return { ok: true, due: r.due.toISOString() };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Error" };
  }
}
