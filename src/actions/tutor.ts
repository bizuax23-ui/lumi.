"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { createConversation, getOwnedConversation } from "@/server/services/tutor";
import { getReadableDocument } from "@/server/services/documents";
import { updateMastery } from "@/server/services/mastery";
import { recordEvent } from "@/server/services/events";
import type { TutorMode } from "@/lib/types";
import { extractTutorQuizzes, tutorQuizKey } from "@/lib/tutor-quiz";

const uuid = z.string().uuid();

export async function createConversationAction(opts: { documentId?: string | null; mode?: TutorMode; subject?: string }) {
  const user = await requireUser();
  const id = await createConversation(user, {
    documentId: opts.documentId && uuid.safeParse(opts.documentId).success ? opts.documentId : null,
    mode: opts.mode,
    subject: opts.subject?.slice(0, 40),
  });
  return { id };
}

/**
 * Records the answer to a comprehension question embedded in a tutor message. Correctness is computed
 * here from the stored message (never trusted from the client), and each question counts once.
 */
export async function answerTutorQuizAction(messageId: string, quizKey: string, choice: number) {
  const user = await requireUser();
  if (!uuid.safeParse(messageId).success || !Number.isInteger(choice)) return { error: "No válido." };
  const db = await getDb();
  const [row] = await db
    .select({ msg: schema.messages, conv: schema.conversations })
    .from(schema.messages)
    .innerJoin(schema.conversations, eq(schema.conversations.id, schema.messages.conversationId))
    .where(and(eq(schema.messages.id, messageId), eq(schema.conversations.userId, user.id)))
    .limit(1);
  if (!row || row.msg.role !== "assistant") return { error: "Mensaje no encontrado." };
  const quiz = extractTutorQuizzes(row.msg.content).find((q) => tutorQuizKey(q.question) === quizKey);
  if (!quiz || choice < 0 || choice >= quiz.options.length) return { error: "Pregunta no encontrada." };
  if (row.msg.meta.quizAnswered?.[quizKey]) return { ok: true, correct: row.msg.meta.quizAnswered[quizKey].correct };
  const correct = choice === quiz.correct;
  const concept = quiz.concept ?? "";
  const meta = { ...row.msg.meta, quizAnswered: { ...(row.msg.meta.quizAnswered ?? {}), [quizKey]: { choice, correct } } };
  await db.update(schema.messages).set({ meta }).where(eq(schema.messages.id, messageId));
  if (concept.trim())
    await updateMastery(user.id, { label: concept, subject: row.conv.subject || "otros", correct, documentId: row.conv.documentIds[0] ?? null });
  await recordEvent(user.id, "quiz_answer", { subject: row.conv.subject, correct, detail: { conversationId: row.conv.id } });
  return { ok: true, correct };
}

export async function setConversationDocumentsAction(conversationId: string, documentIds: string[]) {
  const user = await requireUser();
  const conv = await getOwnedConversation(user.id, conversationId);
  if (!conv) return { error: "Conversación no encontrada." };
  const ids: string[] = [];
  let subject = conv.subject;
  for (const id of documentIds.slice(0, 5)) {
    if (!uuid.safeParse(id).success) continue;
    const d = await getReadableDocument(id, user.id);
    if (d) {
      ids.push(d.id);
      subject ||= d.subject;
    }
  }
  const db = await getDb();
  await db.update(schema.conversations).set({ documentIds: ids, subject, updatedAt: new Date() }).where(eq(schema.conversations.id, conv.id));
  refresh();
  return { ok: true };
}

export async function renameConversationAction(conversationId: string, title: string) {
  const user = await requireUser();
  if (!uuid.safeParse(conversationId).success) return { error: "No válido." };
  const db = await getDb();
  await db
    .update(schema.conversations)
    .set({ title: title.trim().slice(0, 100) || "Conversación" })
    .where(and(eq(schema.conversations.id, conversationId), eq(schema.conversations.userId, user.id)));
  refresh();
  return { ok: true };
}

export async function deleteConversationAction(conversationId: string) {
  const user = await requireUser();
  if (!uuid.safeParse(conversationId).success) return { error: "No válido." };
  const db = await getDb();
  await db.delete(schema.conversations).where(and(eq(schema.conversations.id, conversationId), eq(schema.conversations.userId, user.id)));
  redirect("/tutor");
}

export async function clearAllConversationsAction() {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(schema.conversations).where(eq(schema.conversations.userId, user.id));
  refresh();
  return { ok: true };
}
