import "server-only";
import { randomUUID, createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { getAI, requireAI, engineLabel } from "@/server/ai";
import { PEDAGOGY, GROUNDING, learnerProfile, documentBlock } from "@/server/ai/prompts";
import type { SessionUser } from "@/server/auth/session";
import { ttsEngineName } from "@/server/tts";
import { env } from "@/server/env";
import { documentContextFor, getReadableDocument } from "./documents";
import type { VideoRecommendation, VideoScene } from "@/lib/types";
import { normalizeText } from "@/lib/utils";

const SceneSchema = z.object({
  title: z.string(),
  scenes: z.array(
    z.object({
      layout: z.enum(["title", "bullets", "definition", "example", "steps", "comparison", "formula", "quiz", "summary"]),
      heading: z.string().describe("Titular corto en pantalla"),
      narration: z.string().describe("Lo que dice la voz en off (40-120 palabras), escrito para ser escuchado"),
      emoji: z.string().nullable().describe("Un emoji representativo"),
      body: z.string().nullable().describe("Texto breve en pantalla (definición, ejemplo…)"),
      bullets: z.array(z.string()).describe("Puntos en pantalla (máx. 5, muy cortos); vacío si no aplica"),
      formula: z.string().nullable().describe("Fórmula en LaTeX sin $ (layout formula)"),
      items: z.array(z.object({ label: z.string(), detail: z.string() })).describe("Pasos (layout steps); vacío si no aplica"),
      left: z.object({ title: z.string(), points: z.array(z.string()) }).nullable().describe("Columna izquierda (comparison)"),
      right: z.object({ title: z.string(), points: z.array(z.string()) }).nullable().describe("Columna derecha (comparison)"),
      question: z.object({ prompt: z.string(), options: z.array(z.string()), correctIndex: z.number().int() }).nullable().describe("Pregunta (layout quiz)"),
    }),
  ),
});

export async function generateVideoLesson(user: SessionUser, input: { documentId?: string | null; topic?: string }) {
  const ai = requireAI();
  const doc = input.documentId ? await getReadableDocument(input.documentId, user.id) : null;
  if (input.documentId && !doc) throw new Error("Documento no encontrado.");
  const ctx = doc ? await documentContextFor(doc, doc.title, 100_000) : null;
  const out = await ai.json({
    system: `${PEDAGOGY}\n\n${GROUNDING}\n\nAhora diseñas vídeo-lecciones animadas: una secuencia de escenas (diapositivas animadas) con voz en off. Responde solo con el JSON pedido.`,
    prompt: [
      learnerProfile(user),
      ctx && doc ? documentBlock(doc, ctx.text, ctx.mode) : `Tema: ${input.topic}`,
      `Crea una vídeo-lección de 8-14 escenas (unos 4-7 minutos). Empieza con una escena "title" con gancho, explica por partes con el layout más visual para cada idea (definition, example, steps, comparison, formula, bullets), incluye 1-2 escenas "quiz" para comprobar la comprensión y termina con "summary".
Texto en pantalla mínimo y claro; la explicación va en la narración. Narración natural, sin leer lo que hay en pantalla palabra por palabra.`,
    ].join("\n\n"),
    schema: SceneSchema,
    maxTokens: 12000,
    effort: "medium",
  });
  const scenes: VideoScene[] = out.scenes.map((s) => ({
    id: randomUUID().slice(0, 8),
    layout: s.layout,
    heading: s.heading,
    narration: s.narration,
    emoji: s.emoji ?? undefined,
    body: s.body ?? undefined,
    bullets: s.bullets.length ? s.bullets.slice(0, 6) : undefined,
    formula: s.formula ?? undefined,
    items: s.items.length ? s.items.slice(0, 7) : undefined,
    left: s.left ?? undefined,
    right: s.right ?? undefined,
    question: s.question && s.question.options.length >= 2 ? s.question : undefined,
  }));
  const db = await getDb();
  const [row] = await db
    .insert(schema.videoLessons)
    .values({
      userId: user.id,
      documentId: doc?.id ?? null,
      title: out.title.slice(0, 160),
      topic: input.topic ?? doc?.title ?? "",
      subject: doc?.subject ?? user.subjects?.[0] ?? "otros",
      scenes,
      voiceEngine: ttsEngineName(),
      engine: engineLabel(ai),
    })
    .returning({ id: schema.videoLessons.id });
  return row.id;
}

export async function listVideoLessons(userId: string, documentId?: string) {
  const db = await getDb();
  return db
    .select()
    .from(schema.videoLessons)
    .where(and(eq(schema.videoLessons.userId, userId), documentId ? eq(schema.videoLessons.documentId, documentId) : undefined))
    .orderBy(desc(schema.videoLessons.createdAt))
    .limit(40);
}

export async function getOwnedVideo(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [v] = await db
    .select()
    .from(schema.videoLessons)
    .where(and(eq(schema.videoLessons.id, id), eq(schema.videoLessons.userId, userId)))
    .limit(1);
  return v ?? null;
}

/* ── Recommendations (YouTube Data API v3) ───────────────────────────────── */

function isoDuration(d: string) {
  const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

const RankSchema = z.object({
  picks: z.array(z.object({ videoId: z.string(), reason: z.string().describe("Por qué este vídeo encaja con sus apuntes (1 frase concreta)"), score: z.number().describe("0-100") })),
});

export async function recommendVideos(user: SessionUser, input: { documentId?: string | null; topic?: string }): Promise<{ results: VideoRecommendation[]; query: string; ranked: "ai" | "local" }> {
  if (!env.youtubeApiKey) throw new Error("YOUTUBE_API_KEY no configurada.");
  const doc = input.documentId ? await getReadableDocument(input.documentId, user.id) : null;
  const keywords = doc?.keywords?.slice(0, 6) ?? [];
  const query = (doc ? `${doc.title} ${keywords.slice(0, 3).join(" ")}` : input.topic ?? "").replace(/\s+/g, " ").trim().slice(0, 120);
  if (!query) throw new Error("Falta el tema.");
  const cacheKey = createHash("sha256").update(`${query}|${user.level}`).digest("hex").slice(0, 32);
  const db = await getDb();
  const [cached] = await db.select().from(schema.videoRecommendations).where(eq(schema.videoRecommendations.cacheKey, cacheKey)).limit(1);
  if (cached && Date.now() - cached.createdAt.getTime() < 7 * 86400_000) return { results: cached.results, query, ranked: "local" };

  const search = new URL("https://www.googleapis.com/youtube/v3/search");
  search.search = new URLSearchParams({ part: "snippet", type: "video", maxResults: "20", q: query, relevanceLanguage: "es", safeSearch: "strict", videoEmbeddable: "true", key: env.youtubeApiKey }).toString();
  const sRes = await fetch(search);
  if (!sRes.ok) throw new Error(`YouTube respondió ${sRes.status}.`);
  const sData = (await sRes.json()) as { items: { id: { videoId: string } }[] };
  const ids = sData.items.map((i) => i.id.videoId).filter(Boolean);
  if (!ids.length) return { results: [], query, ranked: "local" };
  const vids = new URL("https://www.googleapis.com/youtube/v3/videos");
  vids.search = new URLSearchParams({ part: "snippet,contentDetails,statistics", id: ids.join(","), key: env.youtubeApiKey }).toString();
  const vRes = await fetch(vids);
  if (!vRes.ok) throw new Error(`YouTube respondió ${vRes.status}.`);
  type V = { id: string; snippet: { title: string; channelTitle: string; description: string; publishedAt: string; thumbnails: Record<string, { url: string }> }; contentDetails: { duration: string }; statistics: { viewCount?: string; likeCount?: string } };
  const vData = (await vRes.json()) as { items: V[] };

  const kw = [...new Set([...normalizeText(query).split(/\s+/), ...keywords.map(normalizeText)])].filter((w) => w.length > 3);
  let candidates: VideoRecommendation[] = vData.items.map((v) => {
    const dur = isoDuration(v.contentDetails.duration);
    const text = normalizeText(`${v.snippet.title} ${v.snippet.description}`);
    const overlap = kw.filter((w) => text.includes(w)).length / Math.max(1, kw.length);
    const views = Number(v.statistics.viewCount ?? 0);
    const likes = Number(v.statistics.likeCount ?? 0);
    const durScore = dur >= 180 && dur <= 1500 ? 1 : dur > 1500 && dur <= 3600 ? 0.6 : 0.3;
    const quality = Math.min(1, Math.log10(views + 10) / 6) * 0.6 + Math.min(1, likes / Math.max(1, views) / 0.04) * 0.4;
    const score = Math.round((overlap * 0.55 + durScore * 0.2 + quality * 0.25) * 100);
    return {
      videoId: v.id,
      title: v.snippet.title,
      channel: v.snippet.channelTitle,
      durationSec: dur,
      description: v.snippet.description.slice(0, 300),
      thumbnail: v.snippet.thumbnails.medium?.url ?? v.snippet.thumbnails.default?.url ?? "",
      url: `https://www.youtube.com/watch?v=${v.id}`,
      reason: overlap > 0.5 ? "Trata directamente los conceptos clave de tus apuntes." : overlap > 0.2 ? "Cubre parte de los conceptos de tus apuntes." : "Relacionado con el tema.",
      score,
      publishedAt: v.snippet.publishedAt,
    };
  });
  candidates = candidates.filter((c) => c.durationSec >= 60).sort((a, b) => b.score - a.score);

  let ranked: "ai" | "local" = "local";
  const ai = getAI();
  if (ai && candidates.length > 3) {
    try {
      const out = await ai.json({
        system: "Eres un profesor que recomienda vídeos educativos de calidad. Elige solo vídeos que encajen de verdad con el contenido y el nivel. Responde con el JSON pedido.",
        prompt: `${learnerProfile(user)}\nApuntes: "${doc?.title ?? input.topic}". Conceptos clave: ${keywords.join(", ") || "(no disponibles)"}.\n\nCandidatos:\n${candidates
          .slice(0, 15)
          .map((c) => `- id=${c.videoId} | ${c.title} | canal: ${c.channel} | ${Math.round(c.durationSec / 60)} min | ${c.description.slice(0, 160)}`)
          .join("\n")}\n\nElige los 6 mejores (o menos si no hay suficientes buenos), ordenados de mejor a peor.`,
        schema: RankSchema,
        maxTokens: 2000,
        effort: "low",
      });
      const byId = new Map(candidates.map((c) => [c.videoId, c]));
      const picked = out.picks.map((p) => byId.get(p.videoId) && { ...byId.get(p.videoId)!, reason: p.reason, score: Math.round(p.score) }).filter(Boolean) as VideoRecommendation[];
      if (picked.length) {
        candidates = picked;
        ranked = "ai";
      }
    } catch {
      /* fall back to local ranking */
    }
  }
  const results = candidates.slice(0, 6);
  await db
    .insert(schema.videoRecommendations)
    .values({ cacheKey, query, results })
    .onConflictDoUpdate({ target: schema.videoRecommendations.cacheKey, set: { results, query, createdAt: new Date() } });
  return { results, query, ranked };
}
