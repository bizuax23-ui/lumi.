import "server-only";
import { and, desc, eq, inArray, ne, sql, or } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import type { SessionUser } from "@/server/auth/session";
import { getAI } from "@/server/ai";
import { similarity } from "@/server/moderation/similarity";
import { checkText } from "@/server/moderation/text";
import { getOwnedDocument } from "./documents";
import { recordEvent } from "./events";
import { normalizeText } from "@/lib/utils";

const PUBLIC = and(eq(schema.documents.visibility, "public"), eq(schema.documents.moderation, "ok"));

export const docCardFields = {
  id: schema.documents.id,
  title: schema.documents.title,
  subject: schema.documents.subject,
  level: schema.documents.level,
  kind: schema.documents.kind,
  status: schema.documents.status,
  pageCount: schema.documents.pageCount,
  wordCount: schema.documents.wordCount,
  updatedAt: schema.documents.updatedAt,
  visibility: schema.documents.visibility,
  keywords: schema.documents.keywords,
  ratingAvg: schema.documents.ratingAvg,
  ratingCount: schema.documents.ratingCount,
  saveCount: schema.documents.saveCount,
  authorName: schema.users.name,
  authorUsername: schema.users.username,
};

type CardRowRaw = { authorName: string | null; authorUsername: string | null } & Record<string, unknown>;
export function withAuthor<T extends CardRowRaw>(rows: T[]) {
  return rows.map(({ authorName, authorUsername, ...r }) => ({
    ...(r as Omit<T, "authorName" | "authorUsername">),
    author: authorName ? { name: authorName, username: authorUsername ?? "" } : null,
  }));
}

/* ── Publishing & moderation ─────────────────────────────────────────────── */

const AiModSchema = z.object({
  verdict: z.enum(["ok", "review"]),
  reasons: z.array(z.string()).describe("Motivos concretos si hay que revisarlo"),
});

export type PublishResult = { status: "published" | "pending" | "blocked"; message: string };

export async function publishDocument(user: SessionUser, docId: string): Promise<PublishResult> {
  const doc = await getOwnedDocument(docId, user.id);
  if (!doc) throw new Error("Documento no encontrado.");
  if (doc.status !== "ready") throw new Error("El documento aún no está listo.");
  const db = await getDb();
  const chunks = await db
    .select({ content: schema.documentChunks.content })
    .from(schema.documentChunks)
    .where(eq(schema.documentChunks.documentId, doc.id))
    .limit(60);
  const sample = chunks.map((c) => c.content).join("\n").slice(0, 30000);
  const notes: string[] = [];

  // 1) Local text checks (insults, explicit content, personal data).
  const local = checkText(`${doc.title}\n${doc.description}\n${sample}`);
  if (local.block) {
    await db.update(schema.documents).set({ moderationNote: local.reasons.join("; ") }).where(eq(schema.documents.id, doc.id));
    return { status: "blocked", message: `No se puede publicar: ${local.reasons.join("; ")}.` };
  }
  notes.push(...local.reasons);

  // 2) Near-duplicate detection against public documents of other users (anti-plagiarism).
  let duplicateOf: { title: string; username: string } | null = null;
  if (doc.signature) {
    const candidates = await db
      .select({ id: schema.documents.id, title: schema.documents.title, signature: schema.documents.signature, username: schema.users.username })
      .from(schema.documents)
      .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
      .where(and(eq(schema.documents.visibility, "public"), ne(schema.documents.ownerId, user.id), eq(schema.documents.subject, doc.subject)))
      .limit(2000);
    for (const c of candidates) {
      if (similarity(doc.signature, c.signature) >= 0.8) {
        duplicateOf = { title: c.title, username: c.username };
        break;
      }
    }
  }
  if (duplicateOf) notes.push(`Muy similar a «${duplicateOf.title}» de @${duplicateOf.username} (posible copia)`);

  // 3) AI review for misleading or inappropriate content (when configured).
  const ai = getAI();
  if (ai && !duplicateOf) {
    try {
      const out = await ai.json({
        system:
          "Eres moderador de una biblioteca de apuntes para estudiantes (incluidos menores). Marca 'review' solo si hay: contenido sexual, odio, acoso, violencia gráfica, datos personales de terceros, spam/publicidad, contenido claramente falso o engañoso presentado como verdadero, o material que parezca un examen oficial filtrado. Errores menores de un estudiante NO son motivo.",
        prompt: `Título: ${doc.title}\nDescripción: ${doc.description}\n\n${sample.slice(0, 15000)}`,
        schema: AiModSchema,
        maxTokens: 800,
        effort: "low",
      });
      if (out.verdict === "review") notes.push(...out.reasons.map((r) => `IA: ${r}`));
    } catch {
      /* if moderation AI fails, fall back to local checks only */
    }
  }

  const pending = notes.length > 0;
  await db
    .update(schema.documents)
    .set({
      visibility: "public",
      publishedAt: doc.publishedAt ?? new Date(),
      moderation: pending ? "pending" : "ok",
      moderationNote: notes.join("; ").slice(0, 1000),
      updatedAt: new Date(),
    })
    .where(eq(schema.documents.id, doc.id));
  if (!pending) await recordEvent(user.id, "publish", { subject: doc.subject, detail: { documentId: doc.id } });
  return pending
    ? { status: "pending", message: "Tu documento está en revisión por el equipo de moderación. Te avisaremos cuando se publique." }
    : { status: "published", message: "¡Publicado en la biblioteca!" };
}

export async function unpublishDocument(user: SessionUser, docId: string) {
  const db = await getDb();
  await db
    .update(schema.documents)
    .set({ visibility: "private", updatedAt: new Date() })
    .where(and(eq(schema.documents.id, docId), eq(schema.documents.ownerId, user.id)));
}

/* ── Search & discovery ──────────────────────────────────────────────────── */

export type LibraryQuery = { q?: string; subject?: string; level?: string; sort?: "relevance" | "recent" | "rating" | "popular"; limit?: number; offset?: number };

export async function searchLibrary(opts: LibraryQuery) {
  const db = await getDb();
  const q = normalizeText(opts.q ?? "").trim().slice(0, 200);
  const tsq = sql`websearch_to_tsquery('spanish', ${q})`;
  const where = and(
    PUBLIC,
    opts.subject ? eq(schema.documents.subject, opts.subject) : undefined,
    opts.level ? eq(schema.documents.level, opts.level) : undefined,
    q ? or(sql`${schema.documents.search} @@ ${tsq}`, sql`${schema.documents.searchText} ilike ${"%" + q.replace(/[%_]/g, "") + "%"}`) : undefined,
  );
  const sort = opts.sort ?? (q ? "relevance" : "popular");
  const order =
    sort === "relevance" && q
      ? [sql`ts_rank(${schema.documents.search}, ${tsq}) desc`, desc(schema.documents.ratingAvg)]
      : sort === "recent"
        ? [desc(schema.documents.publishedAt)]
        : sort === "rating"
          ? [desc(sql`${schema.documents.ratingAvg} * least(${schema.documents.ratingCount}, 5)`), desc(schema.documents.saveCount)]
          : [desc(sql`${schema.documents.saveCount} * 3 + ${schema.documents.viewCount} + ${schema.documents.ratingCount} * 2`), desc(schema.documents.publishedAt)];
  const rows = await db
    .select(docCardFields)
    .from(schema.documents)
    .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
    .where(where)
    .orderBy(...order)
    .limit(opts.limit ?? 24)
    .offset(opts.offset ?? 0);
  return withAuthor(rows);
}

export async function recommendedFor(user: SessionUser, limit = 8) {
  const db = await getDb();
  const subjects = user.subjects?.length ? user.subjects : null;
  const rows = await db
    .select(docCardFields)
    .from(schema.documents)
    .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
    .where(
      and(
        PUBLIC,
        ne(schema.documents.ownerId, user.id),
        subjects ? inArray(schema.documents.subject, subjects) : undefined,
      ),
    )
    .orderBy(
      desc(sql`(case when ${schema.documents.level} = ${user.level ?? ""} then 2 else 0 end) + ${schema.documents.ratingAvg} + ln(1 + ${schema.documents.saveCount})`),
      desc(schema.documents.publishedAt),
    )
    .limit(limit);
  return withAuthor(rows);
}

export async function fromFollowing(userId: string, limit = 8) {
  const db = await getDb();
  const rows = await db
    .select(docCardFields)
    .from(schema.documents)
    .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
    .innerJoin(schema.follows, and(eq(schema.follows.followingId, schema.documents.ownerId), eq(schema.follows.followerId, userId)))
    .where(PUBLIC)
    .orderBy(desc(schema.documents.publishedAt))
    .limit(limit);
  return withAuthor(rows);
}

export async function savedDocuments(userId: string, limit = 30) {
  const db = await getDb();
  const rows = await db
    .select(docCardFields)
    .from(schema.saves)
    .innerJoin(schema.documents, eq(schema.documents.id, schema.saves.documentId))
    .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
    .where(and(eq(schema.saves.userId, userId), PUBLIC))
    .orderBy(desc(schema.saves.createdAt))
    .limit(limit);
  return withAuthor(rows);
}

export async function searchUsers(q: string, limit = 6) {
  const term = q.trim().slice(0, 60).replace(/[%_]/g, "");
  if (!term) return [];
  const db = await getDb();
  return db
    .select({ id: schema.users.id, name: schema.users.name, username: schema.users.username, avatarColor: schema.users.avatarColor, level: schema.users.level })
    .from(schema.users)
    .where(or(sql`${schema.users.username} ilike ${term + "%"}`, sql`${schema.users.name} ilike ${"%" + term + "%"}`))
    .limit(limit);
}

/* ── Interactions ────────────────────────────────────────────────────────── */

const viewed = new Map<string, number>();
export async function recordView(docId: string, userId: string) {
  const k = `${docId}:${userId}`;
  const now = Date.now();
  if ((viewed.get(k) ?? 0) > now - 6 * 3600_000) return;
  viewed.set(k, now);
  const db = await getDb();
  await db.update(schema.documents).set({ viewCount: sql`${schema.documents.viewCount} + 1` }).where(eq(schema.documents.id, docId));
}

export async function communityState(docId: string, userId: string) {
  const db = await getDb();
  const [doc] = await db
    .select({ ownerId: schema.documents.ownerId, ratingAvg: schema.documents.ratingAvg, ratingCount: schema.documents.ratingCount, saveCount: schema.documents.saveCount, viewCount: schema.documents.viewCount, commentCount: schema.documents.commentCount, authorName: schema.users.name, authorUsername: schema.users.username, authorColor: schema.users.avatarColor })
    .from(schema.documents)
    .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
    .where(eq(schema.documents.id, docId))
    .limit(1);
  if (!doc) return null;
  const [[save], [rating], [follow]] = await Promise.all([
    db.select().from(schema.saves).where(and(eq(schema.saves.userId, userId), eq(schema.saves.documentId, docId))).limit(1),
    db.select().from(schema.ratings).where(and(eq(schema.ratings.userId, userId), eq(schema.ratings.documentId, docId))).limit(1),
    db.select().from(schema.follows).where(and(eq(schema.follows.followerId, userId), eq(schema.follows.followingId, doc.ownerId))).limit(1),
  ]);
  const comments = await db
    .select({ id: schema.comments.id, body: schema.comments.body, createdAt: schema.comments.createdAt, userId: schema.comments.userId, name: schema.users.name, username: schema.users.username, color: schema.users.avatarColor })
    .from(schema.comments)
    .innerJoin(schema.users, eq(schema.users.id, schema.comments.userId))
    .where(and(eq(schema.comments.documentId, docId), eq(schema.comments.moderation, "ok")))
    .orderBy(desc(schema.comments.createdAt))
    .limit(50);
  return { ...doc, saved: !!save, myRating: rating?.stars ?? 0, following: !!follow, isOwner: doc.ownerId === userId, comments };
}

export async function toggleSave(userId: string, docId: string) {
  const db = await getDb();
  const [existing] = await db.select().from(schema.saves).where(and(eq(schema.saves.userId, userId), eq(schema.saves.documentId, docId))).limit(1);
  if (existing) {
    await db.delete(schema.saves).where(and(eq(schema.saves.userId, userId), eq(schema.saves.documentId, docId)));
    await db.update(schema.documents).set({ saveCount: sql`greatest(0, ${schema.documents.saveCount} - 1)` }).where(eq(schema.documents.id, docId));
    return false;
  }
  await db.insert(schema.saves).values({ userId, documentId: docId });
  await db.update(schema.documents).set({ saveCount: sql`${schema.documents.saveCount} + 1` }).where(eq(schema.documents.id, docId));
  return true;
}

export async function rateDocument(userId: string, docId: string, stars: number) {
  const db = await getDb();
  await db
    .insert(schema.ratings)
    .values({ userId, documentId: docId, stars })
    .onConflictDoUpdate({ target: [schema.ratings.userId, schema.ratings.documentId], set: { stars, createdAt: new Date() } });
  const [agg] = await db
    .select({ avg: sql<number>`avg(${schema.ratings.stars})`.mapWith(Number), n: sql<number>`count(*)`.mapWith(Number) })
    .from(schema.ratings)
    .where(eq(schema.ratings.documentId, docId));
  await db.update(schema.documents).set({ ratingAvg: agg.avg ?? 0, ratingCount: agg.n ?? 0 }).where(eq(schema.documents.id, docId));
}

export async function addComment(userId: string, docId: string, body: string) {
  const text = body.trim().slice(0, 1500);
  if (text.length < 2) throw new Error("El comentario está vacío.");
  const check = checkText(text);
  if (check.block) throw new Error(`Tu comentario no cumple las normas: ${check.reasons.join("; ")}.`);
  const db = await getDb();
  await db.insert(schema.comments).values({ documentId: docId, userId, body: text, moderation: check.reasons.length ? "pending" : "ok" });
  if (!check.reasons.length)
    await db.update(schema.documents).set({ commentCount: sql`${schema.documents.commentCount} + 1` }).where(eq(schema.documents.id, docId));
  return check.reasons.length ? "pending" : "ok";
}

export async function deleteComment(user: SessionUser, commentId: string) {
  const db = await getDb();
  const [c] = await db.select().from(schema.comments).where(eq(schema.comments.id, commentId)).limit(1);
  if (!c) return;
  if (c.userId !== user.id && user.role === "student") throw new Error("No puedes borrar este comentario.");
  await db.delete(schema.comments).where(eq(schema.comments.id, commentId));
  if (c.moderation === "ok")
    await db.update(schema.documents).set({ commentCount: sql`greatest(0, ${schema.documents.commentCount} - 1)` }).where(eq(schema.documents.id, c.documentId));
}

export async function toggleFollow(userId: string, targetId: string) {
  if (userId === targetId) return false;
  const db = await getDb();
  const [f] = await db.select().from(schema.follows).where(and(eq(schema.follows.followerId, userId), eq(schema.follows.followingId, targetId))).limit(1);
  if (f) {
    await db.delete(schema.follows).where(and(eq(schema.follows.followerId, userId), eq(schema.follows.followingId, targetId)));
    return false;
  }
  await db.insert(schema.follows).values({ followerId: userId, followingId: targetId });
  return true;
}

export async function createReport(userId: string, targetType: "document" | "comment" | "user", targetId: string, reason: string, details: string) {
  const db = await getDb();
  await db.insert(schema.reports).values({ reporterId: userId, targetType, targetId, reason: reason.slice(0, 60), details: details.slice(0, 1000) });
  // Several independent reports hide a document until a moderator reviews it.
  if (targetType === "document") {
    const [{ n }] = await db
      .select({ n: sql<number>`count(distinct ${schema.reports.reporterId})`.mapWith(Number) })
      .from(schema.reports)
      .where(and(eq(schema.reports.targetId, targetId), eq(schema.reports.status, "open")));
    if (n >= 3)
      await db.update(schema.documents).set({ moderation: "pending", moderationNote: "Ocultado automáticamente por varias denuncias" }).where(and(eq(schema.documents.id, targetId), eq(schema.documents.moderation, "ok")));
  }
}

/* ── Profiles ────────────────────────────────────────────────────────────── */

export async function getPublicProfile(username: string, viewerId: string) {
  const db = await getDb();
  const [u] = await db
    .select({ id: schema.users.id, name: schema.users.name, username: schema.users.username, avatarColor: schema.users.avatarColor, bio: schema.users.bio, level: schema.users.level, subjects: schema.users.subjects, xp: schema.users.xp, createdAt: schema.users.createdAt })
    .from(schema.users)
    .where(eq(schema.users.username, username.toLowerCase()))
    .limit(1);
  if (!u) return null;
  const [docs, [followers], [following], [isFollowing]] = await Promise.all([
    db
      .select(docCardFields)
      .from(schema.documents)
      .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
      .where(and(PUBLIC, eq(schema.documents.ownerId, u.id)))
      .orderBy(desc(schema.documents.publishedAt))
      .limit(60),
    db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(schema.follows).where(eq(schema.follows.followingId, u.id)),
    db.select({ n: sql<number>`count(*)`.mapWith(Number) }).from(schema.follows).where(eq(schema.follows.followerId, u.id)),
    db.select().from(schema.follows).where(and(eq(schema.follows.followerId, viewerId), eq(schema.follows.followingId, u.id))).limit(1),
  ]);
  return { user: u, docs: withAuthor(docs), followers: followers.n, following: following.n, isFollowing: !!isFollowing, isMe: u.id === viewerId };
}

/* ── Moderation queue ────────────────────────────────────────────────────── */

export async function moderationQueue() {
  const db = await getDb();
  const pendingDocs = await db
    .select({ id: schema.documents.id, title: schema.documents.title, note: schema.documents.moderationNote, subject: schema.documents.subject, username: schema.users.username, publishedAt: schema.documents.publishedAt })
    .from(schema.documents)
    .innerJoin(schema.users, eq(schema.users.id, schema.documents.ownerId))
    .where(and(eq(schema.documents.visibility, "public"), eq(schema.documents.moderation, "pending")))
    .orderBy(desc(schema.documents.updatedAt))
    .limit(100);
  const openReports = await db
    .select({ id: schema.reports.id, targetType: schema.reports.targetType, targetId: schema.reports.targetId, reason: schema.reports.reason, details: schema.reports.details, createdAt: schema.reports.createdAt, reporter: schema.users.username })
    .from(schema.reports)
    .innerJoin(schema.users, eq(schema.users.id, schema.reports.reporterId))
    .where(eq(schema.reports.status, "open"))
    .orderBy(desc(schema.reports.createdAt))
    .limit(100);
  const pendingComments = await db
    .select({ id: schema.comments.id, body: schema.comments.body, documentId: schema.comments.documentId, username: schema.users.username })
    .from(schema.comments)
    .innerJoin(schema.users, eq(schema.users.id, schema.comments.userId))
    .where(eq(schema.comments.moderation, "pending"))
    .limit(100);
  return { pendingDocs, openReports, pendingComments };
}
