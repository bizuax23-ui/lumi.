"use server";
import { refresh } from "next/cache";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { requireUser, isModerator } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { getReadableDocument } from "@/server/services/documents";
import * as lib from "@/server/services/library";
import { rateLimit } from "@/server/auth/rate-limit";

const uuid = z.string().uuid();

async function guardDoc(docId: string) {
  const user = await requireUser();
  if (!uuid.safeParse(docId).success) throw new Error("Documento no válido.");
  const doc = await getReadableDocument(docId, user.id);
  if (!doc) throw new Error("Documento no encontrado.");
  return { user, doc };
}

async function run<T>(fn: () => Promise<T>): Promise<{ ok: true; value: T; error?: never } | { ok?: never; error: string }> {
  try {
    const out = await fn();
    refresh();
    return { ok: true, value: out };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Error" };
  }
}

export async function publishAction(docId: string) {
  return run(async () => {
    const user = await requireUser();
    if (!rateLimit(`publish:${user.id}`, 20, 3600_000).ok) throw new Error("Demasiadas publicaciones seguidas.");
    return lib.publishDocument(user, docId);
  });
}

export async function unpublishAction(docId: string) {
  return run(async () => lib.unpublishDocument(await requireUser(), docId));
}

export async function toggleSaveAction(docId: string) {
  return run(async () => {
    const { user, doc } = await guardDoc(docId);
    if (doc.ownerId === user.id) throw new Error("No puedes guardar tus propios apuntes.");
    return lib.toggleSave(user.id, docId);
  });
}

export async function rateAction(docId: string, stars: number) {
  return run(async () => {
    const { user, doc } = await guardDoc(docId);
    if (doc.ownerId === user.id) throw new Error("No puedes valorar tus propios apuntes.");
    if (![1, 2, 3, 4, 5].includes(stars)) throw new Error("Valoración no válida.");
    return lib.rateDocument(user.id, docId, stars);
  });
}

export async function commentAction(docId: string, body: string) {
  return run(async () => {
    const { user, doc } = await guardDoc(docId);
    if (doc.visibility !== "public") throw new Error("Solo se puede comentar en apuntes publicados.");
    if (!rateLimit(`comment:${user.id}`, 20, 600_000).ok) throw new Error("Vas muy rápido. Espera un poco.");
    return lib.addComment(user.id, docId, body);
  });
}

export async function deleteCommentAction(commentId: string) {
  return run(async () => {
    if (!uuid.safeParse(commentId).success) throw new Error("No válido.");
    return lib.deleteComment(await requireUser(), commentId);
  });
}

export async function followAction(targetId: string) {
  return run(async () => {
    const user = await requireUser();
    if (!uuid.safeParse(targetId).success) throw new Error("No válido.");
    return lib.toggleFollow(user.id, targetId);
  });
}

export async function reportAction(targetType: "document" | "comment" | "user", targetId: string, reason: string, details: string) {
  return run(async () => {
    const user = await requireUser();
    if (!uuid.safeParse(targetId).success || !["document", "comment", "user"].includes(targetType)) throw new Error("No válido.");
    if (!rateLimit(`report:${user.id}`, 10, 3600_000).ok) throw new Error("Has enviado muchas denuncias. Prueba más tarde.");
    return lib.createReport(user.id, targetType, targetId, reason, details);
  });
}

/* Moderator actions */
async function requireMod() {
  const user = await requireUser();
  if (!isModerator(user)) throw new Error("Solo moderadores.");
  return user;
}

export async function moderateDocumentAction(docId: string, decision: "approve" | "remove", note = "") {
  return run(async () => {
    await requireMod();
    const db = await getDb();
    await db
      .update(schema.documents)
      .set({ moderation: decision === "approve" ? "ok" : "removed", moderationNote: note.slice(0, 500), ...(decision === "remove" ? { visibility: "private" as const } : {}) })
      .where(eq(schema.documents.id, docId));
  });
}

export async function moderateCommentAction(commentId: string, decision: "approve" | "remove") {
  return run(async () => {
    await requireMod();
    const db = await getDb();
    await db.update(schema.comments).set({ moderation: decision === "approve" ? "ok" : "removed" }).where(eq(schema.comments.id, commentId));
  });
}

export async function resolveReportAction(reportId: string, status: "resolved" | "dismissed", resolution = "") {
  return run(async () => {
    const mod = await requireMod();
    const db = await getDb();
    await db.update(schema.reports).set({ status, resolution: resolution.slice(0, 500), resolvedBy: mod.id, resolvedAt: new Date() }).where(eq(schema.reports.id, reportId));
  });
}
