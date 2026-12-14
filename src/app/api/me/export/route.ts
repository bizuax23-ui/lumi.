import { eq, inArray } from "drizzle-orm";
import { getApiUser } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { rateLimit } from "@/server/auth/rate-limit";
import { jsonError } from "@/server/http";

/** Data portability: everything Lumi stores about the user, as one JSON file (original uploads are not included). */
export async function GET() {
  const user = await getApiUser();
  if (!user) return jsonError("No autenticado.", 401);
  if (!rateLimit(`export:${user.id}`, 3, 10 * 60_000).ok) return jsonError("Espera unos minutos antes de volver a exportar.", 429);
  const db = await getDb();
  const id = user.id;
  const [profile] = await db
    .select({
      email: schema.users.email,
      name: schema.users.name,
      username: schema.users.username,
      bio: schema.users.bio,
      level: schema.users.level,
      grade: schema.users.grade,
      school: schema.users.school,
      subjects: schema.users.subjects,
      goals: schema.users.goals,
      prefs: schema.users.prefs,
      xp: schema.users.xp,
      dailyGoalMinutes: schema.users.dailyGoalMinutes,
      createdAt: schema.users.createdAt,
    })
    .from(schema.users)
    .where(eq(schema.users.id, id));

  const documents = await db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      description: schema.documents.description,
      subject: schema.documents.subject,
      level: schema.documents.level,
      kind: schema.documents.kind,
      visibility: schema.documents.visibility,
      createdAt: schema.documents.createdAt,
    })
    .from(schema.documents)
    .where(eq(schema.documents.ownerId, id));
  const docIds = documents.map((d) => d.id);
  const conversations = await db.select().from(schema.conversations).where(eq(schema.conversations.userId, id));
  const convIds = conversations.map((c) => c.id);
  const decks = await db.select().from(schema.decks).where(eq(schema.decks.ownerId, id));
  const deckIds = decks.map((d) => d.id);

  const chunks = docIds.length
    ? await db
        .select({ documentId: schema.documentChunks.documentId, page: schema.documentChunks.page, ord: schema.documentChunks.ord, content: schema.documentChunks.content })
        .from(schema.documentChunks)
        .where(inArray(schema.documentChunks.documentId, docIds))
        .orderBy(schema.documentChunks.ord)
    : [];
  const [materials, messages, cards, quizzes, attempts, mastery, events, planner, audio, videos, comments, ratings, saves, follows] = await Promise.all([
    docIds.length ? db.select({ documentId: schema.materials.documentId, kind: schema.materials.kind, engine: schema.materials.engine, content: schema.materials.content }).from(schema.materials).where(inArray(schema.materials.documentId, docIds)) : [],
    convIds.length ? db.select({ conversationId: schema.messages.conversationId, role: schema.messages.role, content: schema.messages.content, createdAt: schema.messages.createdAt }).from(schema.messages).where(inArray(schema.messages.conversationId, convIds)) : [],
    deckIds.length ? db.select().from(schema.cards).where(inArray(schema.cards.deckId, deckIds)) : [],
    db.select().from(schema.quizzes).where(eq(schema.quizzes.ownerId, id)),
    db.select().from(schema.quizAttempts).where(eq(schema.quizAttempts.userId, id)),
    db.select().from(schema.conceptMastery).where(eq(schema.conceptMastery.userId, id)),
    db.select().from(schema.learningEvents).where(eq(schema.learningEvents.userId, id)),
    db.select().from(schema.studyEvents).where(eq(schema.studyEvents.userId, id)),
    db.select({ title: schema.audioTracks.title, style: schema.audioTracks.style, segments: schema.audioTracks.segments, createdAt: schema.audioTracks.createdAt }).from(schema.audioTracks).where(eq(schema.audioTracks.userId, id)),
    db.select({ title: schema.videoLessons.title, scenes: schema.videoLessons.scenes, createdAt: schema.videoLessons.createdAt }).from(schema.videoLessons).where(eq(schema.videoLessons.userId, id)),
    db.select().from(schema.comments).where(eq(schema.comments.userId, id)),
    db.select().from(schema.ratings).where(eq(schema.ratings.userId, id)),
    db.select().from(schema.saves).where(eq(schema.saves.userId, id)),
    db.select().from(schema.follows).where(eq(schema.follows.followerId, id)),
  ]);

  const body = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      note: "Exportación de tus datos en Lumi. Los archivos originales que subiste se pueden descargar desde cada documento.",
      profile,
      documents: documents.map((d) => ({
        ...d,
        text: chunks
          .filter((c) => c.documentId === d.id)
          .map((c) => c.content)
          .join("\n\n"),
        materials: materials.filter((m) => m.documentId === d.id),
      })),
      conversations: conversations.map((c) => ({ ...c, messages: messages.filter((m) => m.conversationId === c.id) })),
      decks: decks.map((d) => ({ ...d, cards: cards.filter((c) => c.deckId === d.id) })),
      quizzes,
      quizAttempts: attempts,
      conceptMastery: mastery,
      learningEvents: events,
      planner,
      audioLessons: audio,
      videoLessons: videos,
      community: { comments, ratings, saves, follows },
    },
    null,
    2,
  );
  return new Response(body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="lumi-datos-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
