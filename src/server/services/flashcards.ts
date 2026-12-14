import "server-only";
import { and, asc, count, desc, eq, lte, sql } from "drizzle-orm";
import { fsrs, createEmptyCard, Rating, type Grade, type Card as FsrsCard } from "ts-fsrs";
import { getDb, schema } from "@/server/db";
import type { CardRow } from "@/server/db/schema";
import { getAnalysis, getReadableDocument } from "./documents";
import { updateMastery } from "./mastery";
import { recordEvent } from "./events";
import type { FlashcardsContent } from "@/lib/material-schemas";

const scheduler = fsrs({ enable_fuzz: true, request_retention: 0.9 });

function toFsrs(c: CardRow): FsrsCard {
  return {
    due: c.due,
    stability: c.stability,
    difficulty: c.difficulty,
    elapsed_days: c.elapsedDays,
    scheduled_days: c.scheduledDays,
    learning_steps: c.learningSteps,
    reps: c.reps,
    lapses: c.lapses,
    state: c.state,
    last_review: c.lastReview ?? undefined,
  } as FsrsCard;
}

/** Preview of the next interval for each rating (shown on the buttons). */
export function previewIntervals(c: CardRow, now = new Date()) {
  const out: Record<number, Date> = {};
  for (const r of [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy] as Grade[]) out[r] = scheduler.next(toFsrs(c), now, r).card.due;
  return out;
}

export async function createDeckFromDocument(userId: string, docId: string, source: "ai" | "local") {
  const doc = await getReadableDocument(docId, userId);
  if (!doc) throw new Error("Documento no encontrado.");
  const db = await getDb();
  const [existing] = await db
    .select({ id: schema.decks.id })
    .from(schema.decks)
    .where(and(eq(schema.decks.ownerId, userId), eq(schema.decks.documentId, docId), eq(schema.decks.source, source)))
    .limit(1);
  if (existing) return { deckId: existing.id, created: false };

  let cards: { front: string; back: string; concept: string }[] = [];
  if (source === "ai") {
    const [m] = await db
      .select()
      .from(schema.materials)
      .where(and(eq(schema.materials.documentId, docId), eq(schema.materials.kind, "flashcards"), eq(schema.materials.status, "ready")))
      .limit(1);
    cards = ((m?.content as FlashcardsContent | undefined)?.cards ?? []).map((c) => ({ front: c.front, back: c.back, concept: c.concept }));
  } else {
    cards = (await getAnalysis(docId))?.flashcards.map((c) => ({ front: c.front, back: c.back, concept: c.concept })) ?? [];
  }
  if (!cards.length) throw new Error("No hay tarjetas para crear el mazo.");

  const [deck] = await db
    .insert(schema.decks)
    .values({ ownerId: userId, title: doc.title, subject: doc.subject, documentId: docId, source })
    .returning({ id: schema.decks.id });
  await db.insert(schema.cards).values(cards.map((c, i) => ({ deckId: deck.id, front: c.front, back: c.back, concept: c.concept, ord: i })));
  return { deckId: deck.id, created: true };
}

export async function listDecks(userId: string) {
  const db = await getDb();
  const now = new Date();
  return db
    .select({
      id: schema.decks.id,
      title: schema.decks.title,
      subject: schema.decks.subject,
      source: schema.decks.source,
      documentId: schema.decks.documentId,
      updatedAt: schema.decks.updatedAt,
      total: count(schema.cards.id),
      due: sql<number>`count(*) filter (where ${schema.cards.due} <= ${now.toISOString()} and ${schema.cards.state} <> 0)`.mapWith(Number),
      fresh: sql<number>`count(*) filter (where ${schema.cards.state} = 0)`.mapWith(Number),
      mastered: sql<number>`count(*) filter (where ${schema.cards.stability} >= 21)`.mapWith(Number),
    })
    .from(schema.decks)
    .leftJoin(schema.cards, eq(schema.cards.deckId, schema.decks.id))
    .where(eq(schema.decks.ownerId, userId))
    .groupBy(schema.decks.id)
    .orderBy(desc(schema.decks.updatedAt));
}

export async function getOwnedDeck(userId: string, deckId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(deckId)) return null;
  const db = await getDb();
  const [deck] = await db
    .select()
    .from(schema.decks)
    .where(and(eq(schema.decks.id, deckId), eq(schema.decks.ownerId, userId)))
    .limit(1);
  return deck ?? null;
}

export async function deckCards(deckId: string) {
  const db = await getDb();
  return db.select().from(schema.cards).where(eq(schema.cards.deckId, deckId)).orderBy(asc(schema.cards.ord));
}

/** Study queue: due reviews first (most overdue first), then up to `newLimit` new cards. */
export async function studyQueue(deckId: string, newLimit = 15) {
  const db = await getDb();
  const now = new Date();
  const due = await db
    .select()
    .from(schema.cards)
    .where(and(eq(schema.cards.deckId, deckId), lte(schema.cards.due, now), sql`${schema.cards.state} <> 0`))
    .orderBy(asc(schema.cards.due))
    .limit(200);
  const fresh = await db
    .select()
    .from(schema.cards)
    .where(and(eq(schema.cards.deckId, deckId), eq(schema.cards.state, 0)))
    .orderBy(asc(schema.cards.ord))
    .limit(newLimit);
  return [...due, ...fresh];
}

/**
 * Interleaved review across every deck: due cards are dealt round-robin by deck (so subjects
 * alternate instead of coming in blocks), most overdue first within each deck, then a few new cards.
 */
export async function mixedQueue(userId: string, limit = 80, newLimit = 10) {
  const db = await getDb();
  const now = new Date();
  const rows = await db
    .select({ card: schema.cards })
    .from(schema.cards)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.cards.deckId))
    .where(and(eq(schema.decks.ownerId, userId), lte(schema.cards.due, now), sql`${schema.cards.state} <> 0`))
    .orderBy(asc(schema.cards.due))
    .limit(400);
  const byDeck = new Map<string, CardRow[]>();
  for (const { card } of rows) byDeck.set(card.deckId, [...(byDeck.get(card.deckId) ?? []), card]);
  const lanes = [...byDeck.values()];
  const out: CardRow[] = [];
  for (let i = 0; out.length < limit && lanes.some((l) => l.length > i); i++)
    for (const lane of lanes) if (lane[i] && out.length < limit) out.push(lane[i]);
  const fresh = await db
    .select({ card: schema.cards })
    .from(schema.cards)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.cards.deckId))
    .where(and(eq(schema.decks.ownerId, userId), eq(schema.cards.state, 0)))
    .orderBy(asc(schema.cards.ord))
    .limit(newLimit);
  return [...out, ...fresh.map((f) => f.card)];
}

export async function totalDue(userId: string) {
  const db = await getDb();
  const [r] = await db
    .select({ n: count() })
    .from(schema.cards)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.cards.deckId))
    .where(and(eq(schema.decks.ownerId, userId), lte(schema.cards.due, new Date()), sql`${schema.cards.state} <> 0`));
  return r?.n ?? 0;
}

export async function reviewCard(userId: string, cardId: string, rating: Grade) {
  const db = await getDb();
  const [row] = await db
    .select({ card: schema.cards, deck: schema.decks })
    .from(schema.cards)
    .innerJoin(schema.decks, eq(schema.decks.id, schema.cards.deckId))
    .where(and(eq(schema.cards.id, cardId), eq(schema.decks.ownerId, userId)))
    .limit(1);
  if (!row) throw new Error("Tarjeta no encontrada.");
  const now = new Date();
  const { card } = scheduler.next(toFsrs(row.card), now, rating);
  await db
    .update(schema.cards)
    .set({
      due: card.due,
      stability: card.stability,
      difficulty: card.difficulty,
      elapsedDays: card.elapsed_days,
      scheduledDays: card.scheduled_days,
      learningSteps: card.learning_steps,
      reps: card.reps,
      lapses: card.lapses,
      state: card.state,
      lastReview: now,
    })
    .where(eq(schema.cards.id, cardId));
  await db.insert(schema.reviewLogs).values({ cardId, userId, rating, state: card.state, scheduledDays: card.scheduled_days });
  await db.update(schema.decks).set({ updatedAt: now }).where(eq(schema.decks.id, row.deck.id));
  const correct = rating >= Rating.Good;
  if (row.card.concept) await updateMastery(userId, { label: row.card.concept, subject: row.deck.subject, correct, documentId: row.deck.documentId });
  await recordEvent(userId, "flashcard_review", { subject: row.deck.subject, correct, detail: { deckId: row.deck.id, rating } });
  return { due: card.due, state: card.state };
}

export { createEmptyCard, Rating };
