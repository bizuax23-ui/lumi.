import "server-only";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { requireAI, engineLabel } from "@/server/ai";
import { PEDAGOGY, GROUNDING, learnerProfile, documentBlock } from "@/server/ai/prompts";
import type { SessionUser } from "@/server/auth/session";
import { ttsEngineName } from "@/server/tts";
import { documentContextFor, getAnalysis, getReadableDocument } from "./documents";
import type { AudioSegment } from "@/lib/types";

export type AudioStyle = "clase" | "podcast" | "resumen";

const ScriptSchema = z.object({
  title: z.string(),
  segments: z.array(
    z.object({
      speaker: z.enum(["A", "B"]),
      title: z.string().nullable().describe("Título de la parte (solo al empezar un apartado nuevo), o null"),
      text: z.string().describe("Lo que se dice, escrito para ser escuchado"),
    }),
  ),
});

const STYLE_TASK: Record<AudioStyle, string> = {
  clase: `Escribe el guion de una CLASE EXPLICADA en audio de unos 8-12 minutos (1300-1800 palabras), con una sola voz (speaker "A": el profesor).
Estructura: gancho inicial que despierte curiosidad → mapa de lo que vamos a ver → explicación por partes (cada parte empieza con un segmento con "title") → ejemplos cotidianos y analogías → mini-preguntas al oyente con una pausa ("piénsalo un segundo…") y su respuesta → resumen final de 3 ideas → reto para practicar.`,
  podcast: `Escribe el guion de un PÓDCAST EDUCATIVO de unos 10 minutos (1400-1900 palabras) entre dos voces: "A" es Lumi, la profesora que explica, y "B" es Álex, un estudiante curioso que pregunta, se equivoca a veces (errores típicos) y resume con sus palabras.
Diálogo natural, intervenciones cortas (1-4 frases), con humor ligero. Cada bloque temático empieza con un segmento con "title". Termina con un repaso rápido entre los dos.`,
  resumen: `Escribe el guion de un RESUMEN EN AUDIO de unos 3 minutos (400-550 palabras), una sola voz (speaker "A"). Directo a lo importante: idea central, 4-6 ideas clave con un ejemplo breve, y cierre con lo que hay que recordar sí o sí.`,
};

const SPOKEN_RULES = `Reglas del guion hablado:
- Escribe para el oído: frases cortas, conectores naturales ("fíjate", "vale, ahora…"), nada de listas con viñetas, tablas ni símbolos.
- Las fórmulas se dicen en palabras ("x al cuadrado más dos x").
- No leas los apuntes literalmente: explica, reformula y enseña. No menciones números de página.
- Cuando añadas algo que no está en los apuntes, dilo ("esto no viene en tus apuntes, pero te ayudará…").
- Segmentos de 40-160 palabras como máximo cada uno.`;

export async function generateAudio(user: SessionUser, input: { documentId?: string | null; topic?: string; style: AudioStyle }) {
  const ai = requireAI();
  const doc = input.documentId ? await getReadableDocument(input.documentId, user.id) : null;
  if (input.documentId && !doc) throw new Error("Documento no encontrado.");
  const ctx = doc ? await documentContextFor(doc, doc.title, 100_000) : null;
  const out = await ai.json({
    system: `${PEDAGOGY}\n\n${GROUNDING}\n\nAhora eres guionista de audio educativo. Responde solo con el JSON pedido.`,
    prompt: [
      learnerProfile(user),
      ctx && doc ? documentBlock(doc, ctx.text, ctx.mode) : `Tema: ${input.topic}`,
      STYLE_TASK[input.style],
      SPOKEN_RULES,
    ].join("\n\n"),
    schema: ScriptSchema,
    maxTokens: 12000,
    effort: "medium",
  });
  const segments: AudioSegment[] = out.segments
    .filter((s) => s.text.trim())
    .map((s) => ({ speaker: input.style === "podcast" ? s.speaker : "A", title: s.title ?? undefined, text: s.text.trim() }));
  const words = segments.reduce((a, s) => a + s.text.split(/\s+/).length, 0);
  const db = await getDb();
  const [row] = await db
    .insert(schema.audioTracks)
    .values({
      userId: user.id,
      documentId: doc?.id ?? null,
      title: out.title.slice(0, 160),
      style: input.style,
      level: user.level ?? "",
      segments,
      voiceEngine: ttsEngineName(),
      status: "ready",
      durationSec: Math.round((words / 150) * 60),
      engine: engineLabel(ai),
    })
    .returning({ id: schema.audioTracks.id });
  return row.id;
}

/** Without AI: read the key ideas extracted locally (clearly labelled as such). */
export async function createLocalReading(user: SessionUser, documentId: string) {
  const doc = await getReadableDocument(documentId, user.id);
  if (!doc) throw new Error("Documento no encontrado.");
  const analysis = await getAnalysis(doc.id);
  if (!analysis || !analysis.summary.length) throw new Error("No hay ideas clave que leer.");
  const segments: AudioSegment[] = [
    { speaker: "A", title: "Ideas clave", text: `Ideas clave de ${doc.title}.` },
    ...analysis.summary.map((s) => ({ speaker: "A" as const, text: s.text })),
    ...(analysis.definitions.length
      ? [{ speaker: "A" as const, title: "Definiciones", text: analysis.definitions.slice(0, 8).map((d) => `${d.term}: ${d.definition}`).join(". ") }]
      : []),
  ];
  const db = await getDb();
  const [row] = await db
    .insert(schema.audioTracks)
    .values({
      userId: user.id,
      documentId: doc.id,
      title: `Ideas clave · ${doc.title}`.slice(0, 160),
      style: "resumen",
      segments,
      voiceEngine: ttsEngineName(),
      status: "ready",
      durationSec: Math.round((segments.reduce((a, s) => a + s.text.split(/\s+/).length, 0) / 150) * 60),
      engine: "local",
    })
    .returning({ id: schema.audioTracks.id });
  return row.id;
}

export async function listTracks(userId: string, opts: { documentId?: string; limit?: number } = {}) {
  const db = await getDb();
  return db
    .select()
    .from(schema.audioTracks)
    .where(and(eq(schema.audioTracks.userId, userId), opts.documentId ? eq(schema.audioTracks.documentId, opts.documentId) : undefined))
    .orderBy(desc(schema.audioTracks.updatedAt))
    .limit(opts.limit ?? 50);
}

export async function getOwnedTrack(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [t] = await db
    .select()
    .from(schema.audioTracks)
    .where(and(eq(schema.audioTracks.id, id), eq(schema.audioTracks.userId, userId)))
    .limit(1);
  return t ?? null;
}
