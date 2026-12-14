import {
  pgTable,
  uuid,
  text,
  timestamp,
  integer,
  boolean,
  jsonb,
  real,
  primaryKey,
  index,
  uniqueIndex,
  customType,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type {
  UserPrefs,
  MaterialKind,
  QuizQuestion,
  QuizAnswer,
  QuizResult,
  AudioSegment,
  VideoScene,
  Misconception,
  MessageAttachment,
  MessageMeta,
  VideoRecommendation,
} from "@/lib/types";

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

const ts = (name: string) => timestamp(name, { withTimezone: true });

/* ── Identity ────────────────────────────────────────────────────────────── */

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  username: text("username").notNull().unique(),
  avatarColor: text("avatar_color").notNull().default("#7A52FF"),
  bio: text("bio").notNull().default(""),
  role: text("role", { enum: ["student", "moderator", "admin"] }).notNull().default("student"),
  level: text("level").notNull().default("eso"),
  grade: text("grade").notNull().default(""),
  school: text("school").notNull().default(""),
  subjects: text("subjects").array().notNull().default(sql`'{}'::text[]`),
  goals: text("goals").array().notNull().default(sql`'{}'::text[]`),
  prefs: jsonb("prefs").$type<UserPrefs>().notNull().default({}),
  onboarded: boolean("onboarded").notNull().default(false),
  xp: integer("xp").notNull().default(0),
  dailyGoalMinutes: integer("daily_goal_minutes").notNull().default(20),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(), // sha256(token)
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/* ── Documents ───────────────────────────────────────────────────────────── */

export const documents = pgTable(
  "documents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    subject: text("subject").notNull().default("otros"),
    level: text("level").notNull().default("eso"),
    kind: text("kind", { enum: ["pdf", "image", "docx", "pptx", "text"] }).notNull(),
    mimeType: text("mime_type").notNull(),
    fileName: text("file_name").notNull().default(""),
    sizeBytes: integer("size_bytes").notNull().default(0),
    storageKey: text("storage_key"),
    status: text("status", { enum: ["uploaded", "processing", "ready", "needs_ocr", "failed"] })
      .notNull()
      .default("uploaded"),
    statusDetail: text("status_detail").notNull().default(""),
    extraction: text("extraction").notNull().default(""), // e.g. "pdf-text", "ocr-tesseract", "ocr-ai"
    pageCount: integer("page_count").notNull().default(0),
    wordCount: integer("word_count").notNull().default(0),
    language: text("language").notNull().default("es"),
    keywords: text("keywords").array().notNull().default(sql`'{}'::text[]`),
    visibility: text("visibility", { enum: ["private", "public"] }).notNull().default("private"),
    publishedAt: ts("published_at"),
    moderation: text("moderation", { enum: ["ok", "pending", "flagged", "removed"] })
      .notNull()
      .default("ok"),
    moderationNote: text("moderation_note").notNull().default(""),
    contentHash: text("content_hash").notNull().default(""),
    signature: jsonb("signature").$type<number[]>(),
    searchText: text("search_text").notNull().default(""),
    search: tsvector("search").generatedAlwaysAs(
      sql`to_tsvector('spanish', coalesce(search_text, ''))`,
    ),
    ratingAvg: real("rating_avg").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    saveCount: integer("save_count").notNull().default(0),
    viewCount: integer("view_count").notNull().default(0),
    commentCount: integer("comment_count").notNull().default(0),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [
    index("documents_owner_idx").on(t.ownerId, t.updatedAt),
    index("documents_public_idx").on(t.visibility, t.moderation, t.publishedAt),
    index("documents_subject_idx").on(t.subject),
    index("documents_search_idx").using("gin", t.search),
  ],
);

export const documentChunks = pgTable(
  "document_chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    ord: integer("ord").notNull(),
    page: integer("page").notNull().default(1),
    heading: text("heading").notNull().default(""),
    content: text("content").notNull(),
    searchText: text("search_text").notNull().default(""),
    search: tsvector("search").generatedAlwaysAs(
      sql`to_tsvector('spanish', coalesce(search_text, ''))`,
    ),
  },
  (t) => [
    index("chunks_doc_idx").on(t.documentId, t.ord),
    index("chunks_search_idx").using("gin", t.search),
  ],
);

export const materials = pgTable(
  "materials",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    kind: text("kind").$type<MaterialKind>().notNull(),
    status: text("status", { enum: ["generating", "ready", "failed"] }).notNull().default("generating"),
    engine: text("engine").notNull().default("local"),
    content: jsonb("content").$type<unknown>(),
    error: text("error").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("materials_doc_kind_idx").on(t.documentId, t.kind)],
);

/* ── Tutor ───────────────────────────────────────────────────────────────── */

export const conversations = pgTable(
  "conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull().default("Nueva conversación"),
    mode: text("mode").notNull().default("tutor"),
    level: text("level").notNull().default(""),
    subject: text("subject").notNull().default(""),
    documentIds: uuid("document_ids").array().notNull().default(sql`'{}'::uuid[]`),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("conversations_user_idx").on(t.userId, t.updatedAt)],
);

export const messages = pgTable(
  "messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => conversations.id, { onDelete: "cascade" }),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    content: text("content").notNull(),
    attachments: jsonb("attachments").$type<MessageAttachment[]>().notNull().default([]),
    meta: jsonb("meta").$type<MessageMeta>().notNull().default({}),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("messages_conv_idx").on(t.conversationId, t.createdAt)],
);

/* ── Flashcards (FSRS) ───────────────────────────────────────────────────── */

export const decks = pgTable(
  "decks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    subject: text("subject").notNull().default("otros"),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    source: text("source", { enum: ["manual", "ai", "local"] }).notNull().default("manual"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("decks_owner_idx").on(t.ownerId)],
);

export const cards = pgTable(
  "cards",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    deckId: uuid("deck_id")
      .notNull()
      .references(() => decks.id, { onDelete: "cascade" }),
    front: text("front").notNull(),
    back: text("back").notNull(),
    concept: text("concept").notNull().default(""),
    ord: integer("ord").notNull().default(0),
    // FSRS state
    due: ts("due").notNull().defaultNow(),
    stability: real("stability").notNull().default(0),
    difficulty: real("difficulty").notNull().default(0),
    elapsedDays: integer("elapsed_days").notNull().default(0),
    scheduledDays: integer("scheduled_days").notNull().default(0),
    learningSteps: integer("learning_steps").notNull().default(0),
    reps: integer("reps").notNull().default(0),
    lapses: integer("lapses").notNull().default(0),
    state: integer("state").notNull().default(0), // 0 new, 1 learning, 2 review, 3 relearning
    lastReview: ts("last_review"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("cards_deck_idx").on(t.deckId, t.due)],
);

export const reviewLogs = pgTable(
  "review_logs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id")
      .notNull()
      .references(() => cards.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: integer("rating").notNull(),
    state: integer("state").notNull(),
    scheduledDays: integer("scheduled_days").notNull().default(0),
    reviewedAt: ts("reviewed_at").notNull().defaultNow(),
  },
  (t) => [index("review_logs_user_idx").on(t.userId, t.reviewedAt)],
);

/* ── Quizzes, exams and exercise sets ────────────────────────────────────── */

export const quizzes = pgTable(
  "quizzes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    subject: text("subject").notNull().default("otros"),
    topic: text("topic").notNull().default(""),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    kind: text("kind", { enum: ["exam", "practice", "exercises"] }).notNull().default("exam"),
    difficulty: integer("difficulty").notNull().default(3),
    timeLimitSec: integer("time_limit_sec"),
    questions: jsonb("questions").$type<QuizQuestion[]>().notNull().default([]),
    source: text("source", { enum: ["manual", "ai", "local"] }).notNull().default("ai"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("quizzes_owner_idx").on(t.ownerId, t.createdAt)],
);

export const quizAttempts = pgTable(
  "quiz_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    quizId: uuid("quiz_id")
      .notNull()
      .references(() => quizzes.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    answers: jsonb("answers").$type<QuizAnswer[]>().notNull().default([]),
    results: jsonb("results").$type<QuizResult[]>().notNull().default([]),
    score: real("score").notNull().default(0),
    maxScore: real("max_score").notNull().default(0),
    status: text("status", { enum: ["in_progress", "graded"] }).notNull().default("in_progress"),
    startedAt: ts("started_at").notNull().defaultNow(),
    finishedAt: ts("finished_at"),
  },
  (t) => [index("attempts_user_idx").on(t.userId, t.startedAt)],
);

/* ── Adaptive learning ───────────────────────────────────────────────────── */

export const conceptMastery = pgTable(
  "concept_mastery",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conceptKey: text("concept_key").notNull(),
    label: text("label").notNull(),
    subject: text("subject").notNull().default("otros"),
    pKnown: real("p_known").notNull().default(0.3),
    attempts: integer("attempts").notNull().default(0),
    correct: integer("correct").notNull().default(0),
    streak: integer("streak").notNull().default(0),
    misconceptions: jsonb("misconceptions").$type<Misconception[]>().notNull().default([]),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    lastSeen: ts("last_seen").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.conceptKey] }), index("mastery_user_idx").on(t.userId, t.pKnown)],
);

export const learningEvents = pgTable(
  "learning_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(), // quiz_answer | flashcard_review | exercise | exam | tutor_message | document_upload | audio_listen | video_watch
    conceptKey: text("concept_key"),
    subject: text("subject").notNull().default(""),
    correct: boolean("correct"),
    xp: integer("xp").notNull().default(0),
    detail: jsonb("detail").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("events_user_idx").on(t.userId, t.createdAt)],
);

/* ── Planner ─────────────────────────────────────────────────────────────── */

export const studyEvents = pgTable(
  "study_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type", { enum: ["exam", "task", "session", "goal"] }).notNull(),
    title: text("title").notNull(),
    subject: text("subject").notNull().default(""),
    notes: text("notes").notNull().default(""),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at"),
    allDay: boolean("all_day").notNull().default(false),
    done: boolean("done").notNull().default(false),
    remindAt: ts("remind_at"),
    remindedAt: ts("reminded_at"),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    parentId: uuid("parent_id"), // sessions generated for an exam
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("study_events_user_idx").on(t.userId, t.startsAt)],
);

/* ── Multimedia ──────────────────────────────────────────────────────────── */

export const audioTracks = pgTable(
  "audio_tracks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    style: text("style", { enum: ["clase", "podcast", "resumen"] }).notNull(),
    level: text("level").notNull().default(""),
    segments: jsonb("segments").$type<AudioSegment[]>().notNull().default([]),
    voiceEngine: text("voice_engine").notNull().default("browser"),
    status: text("status", { enum: ["script", "rendering", "ready", "failed"] }).notNull().default("script"),
    durationSec: integer("duration_sec").notNull().default(0),
    progressSegment: integer("progress_segment").notNull().default(0),
    progressOffset: real("progress_offset").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    engine: text("engine").notNull().default("local"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (t) => [index("audio_user_idx").on(t.userId, t.updatedAt)],
);

export const videoLessons = pgTable(
  "video_lessons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: uuid("document_id").references(() => documents.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    topic: text("topic").notNull().default(""),
    subject: text("subject").notNull().default("otros"),
    scenes: jsonb("scenes").$type<VideoScene[]>().notNull().default([]),
    voiceEngine: text("voice_engine").notNull().default("browser"),
    engine: text("engine").notNull().default("ai"),
    progressScene: integer("progress_scene").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("video_user_idx").on(t.userId, t.createdAt)],
);

export const videoRecommendations = pgTable("video_recommendations", {
  cacheKey: text("cache_key").primaryKey(),
  query: text("query").notNull(),
  results: jsonb("results").$type<VideoRecommendation[]>().notNull().default([]),
  createdAt: ts("created_at").notNull().defaultNow(),
});

/* ── Community ───────────────────────────────────────────────────────────── */

export const follows = pgTable(
  "follows",
  {
    followerId: uuid("follower_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    followingId: uuid("following_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.followerId, t.followingId] }), index("follows_following_idx").on(t.followingId)],
);

export const saves = pgTable(
  "saves",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.documentId] })],
);

export const ratings = pgTable(
  "ratings",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    stars: integer("stars").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.documentId] })],
);

export const comments = pgTable(
  "comments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    documentId: uuid("document_id")
      .notNull()
      .references(() => documents.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    moderation: text("moderation", { enum: ["ok", "pending", "removed"] }).notNull().default("ok"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("comments_doc_idx").on(t.documentId, t.createdAt)],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetType: text("target_type", { enum: ["document", "comment", "user"] }).notNull(),
    targetId: uuid("target_id").notNull(),
    reason: text("reason").notNull(),
    details: text("details").notNull().default(""),
    status: text("status", { enum: ["open", "resolved", "dismissed"] }).notNull().default("open"),
    resolution: text("resolution").notNull().default(""),
    resolvedBy: uuid("resolved_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
    resolvedAt: ts("resolved_at"),
  },
  (t) => [index("reports_status_idx").on(t.status, t.createdAt)],
);

export type User = typeof users.$inferSelect;
export type DocumentRow = typeof documents.$inferSelect;
export type ChunkRow = typeof documentChunks.$inferSelect;
export type MaterialRow = typeof materials.$inferSelect;
export type ConversationRow = typeof conversations.$inferSelect;
export type MessageRow = typeof messages.$inferSelect;
export type DeckRow = typeof decks.$inferSelect;
export type CardRow = typeof cards.$inferSelect;
export type QuizRow = typeof quizzes.$inferSelect;
export type AttemptRow = typeof quizAttempts.$inferSelect;
export type StudyEventRow = typeof studyEvents.$inferSelect;
export type AudioTrackRow = typeof audioTracks.$inferSelect;
export type VideoLessonRow = typeof videoLessons.$inferSelect;
export type MasteryRow = typeof conceptMastery.$inferSelect;

/* ── Notifications & app settings ────────────────────────────────────────── */

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    userAgent: text("user_agent").notNull().default(""),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [uniqueIndex("push_endpoint_idx").on(t.endpoint), index("push_user_idx").on(t.userId)],
);

/** Server-side key/value settings (e.g. generated VAPID keys). Never exposed to clients. */
export const appSettings = pgTable("app_settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
