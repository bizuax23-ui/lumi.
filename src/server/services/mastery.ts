import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { normalizeText, slugify } from "@/lib/utils";
import type { Misconception } from "@/lib/types";

/**
 * Bayesian Knowledge Tracing (per concept). Parameters are standard defaults:
 * slip = P(wrong | known), guess = P(right | unknown), learn = P(transit) after each attempt.
 */
const SLIP = 0.1;
const GUESS = 0.2;
const LEARN = 0.15;

export function bktUpdate(pKnown: number, correct: boolean, guess = GUESS): number {
  const posterior = correct
    ? (pKnown * (1 - SLIP)) / (pKnown * (1 - SLIP) + (1 - pKnown) * guess)
    : (pKnown * SLIP) / (pKnown * SLIP + (1 - pKnown) * (1 - guess));
  return Math.min(0.995, Math.max(0.01, posterior + (1 - posterior) * LEARN));
}

export function conceptKey(subject: string, label: string) {
  return `${subject}:${slugify(normalizeText(label)).slice(0, 80)}`;
}

export const MASTERED = 0.85;
export const WEAK = 0.5;

export async function updateMastery(
  userId: string,
  input: {
    label: string;
    subject: string;
    correct: boolean;
    documentId?: string | null;
    /** Lower guess probability for open questions (harder to guess). */
    open?: boolean;
    misconception?: { skill: string; description: string } | null;
  },
) {
  const label = input.label.trim().slice(0, 120);
  if (!label) return;
  const key = conceptKey(input.subject, label);
  const db = await getDb();
  const [row] = await db
    .select()
    .from(schema.conceptMastery)
    .where(and(eq(schema.conceptMastery.userId, userId), eq(schema.conceptMastery.conceptKey, key)))
    .limit(1);
  const prev = row?.pKnown ?? 0.3;
  const pKnown = bktUpdate(prev, input.correct, input.open ? 0.05 : GUESS);
  let misconceptions: Misconception[] = row?.misconceptions ?? [];
  const now = new Date().toISOString();
  if (input.misconception) {
    const skill = input.misconception.skill.slice(0, 120);
    const existing = misconceptions.find((m) => normalizeText(m.skill) === normalizeText(skill));
    if (existing) {
      existing.count += 1;
      existing.description = input.misconception.description.slice(0, 400);
      existing.lastSeen = now;
      existing.resolved = false;
    } else misconceptions = [...misconceptions, { skill, description: input.misconception.description.slice(0, 400), count: 1, lastSeen: now }].slice(-12);
  } else if (input.correct) {
    // A streak of correct answers marks old misconceptions as resolved.
    if ((row?.streak ?? 0) >= 2) misconceptions = misconceptions.map((m) => ({ ...m, resolved: true }));
  }
  const values = {
    userId,
    conceptKey: key,
    label,
    subject: input.subject,
    pKnown,
    attempts: (row?.attempts ?? 0) + 1,
    correct: (row?.correct ?? 0) + (input.correct ? 1 : 0),
    streak: input.correct ? (row?.streak ?? 0) + 1 : 0,
    misconceptions,
    documentId: input.documentId ?? row?.documentId ?? null,
    lastSeen: new Date(),
  };
  await db
    .insert(schema.conceptMastery)
    .values(values)
    .onConflictDoUpdate({ target: [schema.conceptMastery.userId, schema.conceptMastery.conceptKey], set: values });
  return { key, pKnown, prev };
}

export async function weakConcepts(userId: string, limit = 8, subject?: string) {
  const db = await getDb();
  return db
    .select()
    .from(schema.conceptMastery)
    .where(
      and(
        eq(schema.conceptMastery.userId, userId),
        sql`${schema.conceptMastery.pKnown} < ${MASTERED}`,
        subject ? eq(schema.conceptMastery.subject, subject) : undefined,
      ),
    )
    .orderBy(asc(schema.conceptMastery.pKnown), desc(schema.conceptMastery.lastSeen))
    .limit(limit);
}

export async function masteryOverview(userId: string) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.conceptMastery)
    .where(eq(schema.conceptMastery.userId, userId))
    .orderBy(desc(schema.conceptMastery.lastSeen));
  const bySubject = new Map<string, { total: number; mastered: number; weak: number; avg: number }>();
  for (const r of rows) {
    const s = bySubject.get(r.subject) ?? { total: 0, mastered: 0, weak: 0, avg: 0 };
    s.total++;
    s.avg += r.pKnown;
    if (r.pKnown >= MASTERED) s.mastered++;
    else if (r.pKnown < WEAK) s.weak++;
    bySubject.set(r.subject, s);
  }
  for (const s of bySubject.values()) s.avg = s.total ? s.avg / s.total : 0;
  return { rows, bySubject };
}
