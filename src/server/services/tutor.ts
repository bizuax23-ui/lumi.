import "server-only";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import type { ConversationRow, DocumentRow, MessageRow } from "@/server/db/schema";
import type { SessionUser } from "@/server/auth/session";
import { PEDAGOGY, GROUNDING, learnerProfile } from "@/server/ai/prompts";
import type { AIContentPart, AIMessage } from "@/server/ai/provider";
import { getStorage } from "@/server/storage";
import { documentContextFor, getReadableDocument, pageLabel } from "./documents";
import { weakConcepts } from "./mastery";
import type { TutorMode } from "@/lib/types";
import { normalizeText, truncate } from "@/lib/utils";

export const TUTOR_MODES: { id: TutorMode; label: string; emoji: string; hint: string }[] = [
  { id: "tutor", label: "Profesor particular", emoji: "🧑‍🏫", hint: "Te guía paso a paso y comprueba que lo entiendes" },
  { id: "explicacion", label: "Explícamelo", emoji: "💡", hint: "Una explicación clara y completa" },
  { id: "cero", label: "Desde cero", emoji: "🌱", hint: "Sin dar nada por sabido" },
  { id: "pasos", label: "Paso a paso", emoji: "🪜", hint: "Procedimientos y problemas resueltos" },
  { id: "ejemplos", label: "Con ejemplos", emoji: "🧩", hint: "Ejemplos cotidianos y analogías" },
  { id: "visual", label: "Visual", emoji: "🗺️", hint: "Esquemas, tablas y diagramas" },
  { id: "examen", label: "Modo examen", emoji: "📝", hint: "Te pregunta como en un examen y corrige" },
  { id: "repaso", label: "Repaso", emoji: "🔁", hint: "Detecta lo que debes reforzar" },
];

const MODE_RULES: Record<TutorMode, string> = {
  tutor: `MODO PROFESOR PARTICULAR. Conversación continua y adaptativa, como una clase particular:
- Antes de explicar algo complejo, averigua con UNA pregunta breve qué sabe ya el estudiante (salvo que ya lo sepas por la conversación).
- Explica en bloques cortos (3-6 frases) y después comprueba la comprensión con una pregunta (a menudo un bloque quiz).
- Si acierta, avanza y sube un poco la dificultad. Si falla, identifica el error concreto de razonamiento y vuelve a explicar con OTRO enfoque (otra analogía, más pasos, un dibujo/esquema, un ejemplo resuelto). Nunca repitas la misma explicación.
- Usa el método socrático cuando ayude: guía con preguntas para que llegue él a la respuesta, pero sin hacerle sufrir: si se atasca dos veces, explícaselo.`,
  explicacion: `MODO EXPLICACIÓN. Da una explicación clara, completa y bien estructurada (títulos ###, negritas en lo clave), con un ejemplo y un pequeño resumen final. Termina con una pregunta de comprobación (bloque quiz).`,
  cero: `MODO DESDE CERO. Supón que el estudiante no sabe nada del tema. Empieza por la intuición y los conceptos previos imprescindibles, define cada término nuevo con palabras sencillas, avanza en pasos muy pequeños y usa analogías cotidianas. Nada de jerga sin explicar.`,
  pasos: `MODO PASO A PASO. Descompón todo en pasos numerados. En problemas: datos → qué se pide → plan → resolución paso a paso explicando el porqué de cada paso → comprobación del resultado → errores típicos. Si el estudiante te envía su intento, revísalo paso a paso e indica EXACTAMENTE en qué paso está el error y por qué.`,
  ejemplos: `MODO EJEMPLOS. Explica a través de ejemplos concretos y cotidianos y analogías, de más sencillo a más complejo, y al final extrae la idea general. Propón un ejemplo para que lo resuelva el estudiante.`,
  visual: `MODO VISUAL. Apóyate en representaciones visuales: diagramas en bloques \`\`\`mermaid (flowchart TD/LR, mindmap, timeline o sequenceDiagram; etiquetas cortas y sin paréntesis ni comillas dentro de los nodos), tablas comparativas en Markdown y esquemas con listas anidadas. Acompaña cada visual con una explicación breve.`,
  examen: `MODO EXAMEN. Actúa como examinador amable. Haz UNA pregunta cada vez (tipo examen real, variando el tipo: test con bloque quiz, respuesta corta, desarrollo, problema). Espera la respuesta. Corrige con nota orientativa, explica qué faltaba o qué está mal y por qué, y pasa a la siguiente pregunta. Ajusta la dificultad a cómo responde. Al cabo de 5-8 preguntas, haz un balance con puntos fuertes y qué repasar.`,
  repaso: `MODO REPASO. Objetivo: detectar qué conceptos necesita reforzar. Empieza por los conceptos débiles del perfil (si los hay) o por los más importantes de los apuntes. Haz preguntas rápidas de recuperación (bloques quiz y preguntas cortas), y cuando falle, explica brevemente y vuelve a preguntar más tarde de otra forma (práctica espaciada e intercalada). Termina con una lista de "Lo que ya dominas" y "Lo que tienes que repasar".`,
};

const FORMAT_RULES = `Formato de tus respuestas:
- Markdown. Títulos ### solo si la respuesta es larga. Frases cortas. Negrita para los términos clave.
- Matemáticas en LaTeX: $...$ en línea y $$...$$ en bloque.
- Cuando cites o parafrasees los apuntes, ponlo dentro de un bloque así (y cita la página con su etiqueta, p. ej. [p. 3]):
:::apuntes
Texto basado en los apuntes [p. 3]
:::
- Cuando añadas información que NO está en los apuntes del estudiante, ponla dentro de:
:::extra
Información complementaria…
:::
- Para comprobar la comprensión puedes incluir una pregunta interactiva de opción múltiple con este bloque exacto (JSON válido en una sola línea o varias):
\`\`\`quiz
{"question": "…", "options": ["…", "…", "…", "…"], "correct": 0, "explanation": "Por qué es la correcta y por qué fallan las otras", "concept": "nombre corto del concepto"}
\`\`\`
  Máximo un bloque quiz por respuesta. Después del bloque quiz no sigas explicando la respuesta: espera a que conteste.
- Sé conciso: mejor varias respuestas cortas que una muy larga (salvo que te pidan algo completo).
- Nunca digas que has leído algo que no está en el contexto. Si te preguntan por algo de los apuntes que no aparece en ellos, dilo claramente y ofrece explicarlo igualmente como información complementaria.`;

export function tutorSystemPrompt(mode: TutorMode) {
  return `${PEDAGOGY}\n\n${GROUNDING}\n\n${FORMAT_RULES}\n\n${MODE_RULES[mode] ?? MODE_RULES.tutor}`;
}

export async function createConversation(user: SessionUser, opts: { documentId?: string | null; mode?: TutorMode; subject?: string }) {
  let doc: DocumentRow | null = null;
  if (opts.documentId) doc = await getReadableDocument(opts.documentId, user.id);
  const db = await getDb();
  const [row] = await db
    .insert(schema.conversations)
    .values({
      userId: user.id,
      title: doc ? truncate(doc.title, 70) : "Nueva conversación",
      mode: opts.mode && MODE_RULES[opts.mode] ? opts.mode : "tutor",
      level: user.level ?? "",
      subject: doc?.subject ?? opts.subject ?? "",
      documentIds: doc ? [doc.id] : [],
    })
    .returning({ id: schema.conversations.id });
  return row.id;
}

export async function getOwnedConversation(userId: string, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = await getDb();
  const [c] = await db
    .select()
    .from(schema.conversations)
    .where(and(eq(schema.conversations.id, id), eq(schema.conversations.userId, userId)))
    .limit(1);
  return c ?? null;
}

export async function listConversations(userId: string, limit = 30) {
  const db = await getDb();
  return db
    .select({
      id: schema.conversations.id,
      title: schema.conversations.title,
      mode: schema.conversations.mode,
      subject: schema.conversations.subject,
      updatedAt: schema.conversations.updatedAt,
      documentIds: schema.conversations.documentIds,
      messages: sql<number>`(select count(*) from messages m where m.conversation_id = ${schema.conversations.id})`.mapWith(Number),
    })
    .from(schema.conversations)
    .where(eq(schema.conversations.userId, userId))
    .orderBy(desc(schema.conversations.updatedAt))
    .limit(limit);
}

export async function conversationMessages(conversationId: string, limit = 200) {
  const db = await getDb();
  const rows = await db
    .select()
    .from(schema.messages)
    .where(eq(schema.messages.conversationId, conversationId))
    .orderBy(desc(schema.messages.createdAt))
    .limit(limit);
  return rows.reverse();
}

export async function conversationDocuments(conv: ConversationRow, userId: string) {
  if (!conv.documentIds.length) return [];
  const docs = await Promise.all(conv.documentIds.map((id) => getReadableDocument(id, userId)));
  return docs.filter((d): d is DocumentRow => !!d && d.status === "ready");
}

/** Documents are sent in the cached context block; each one gets a share of the budget. */
export async function buildDocumentContext(docs: DocumentRow[], query: string) {
  if (!docs.length) return "";
  const budget = Math.floor(160_000 / docs.length);
  const parts = await Promise.all(
    docs.map(async (d) => {
      const ctx = await documentContextFor(d, query, budget);
      return `<apuntes id="${d.id}" titulo="${d.title.replace(/"/g, "'")}" asignatura="${d.subject}" tipo="${d.kind}"${ctx.mode === "retrieved" ? ' nota="documento largo: solo los fragmentos más relevantes"' : ""}>\n${ctx.text}\n</apuntes>`;
    }),
  );
  return `Apuntes del estudiante (fuente principal; cita las páginas con sus etiquetas):\n\n${parts.join("\n\n")}`;
}

export async function turnContext(user: SessionUser, conv: ConversationRow) {
  const weak = await weakConcepts(user.id, 6, conv.subject || undefined);
  const lines = [learnerProfile(user)];
  if (weak.length)
    lines.push(
      `Conceptos que aún no domina: ${weak
        .map((w) => {
          const mis = w.misconceptions.filter((m) => !m.resolved).map((m) => `${m.skill}: ${m.description}`);
          return `${w.label} (${Math.round(w.pKnown * 100)}%)${mis.length ? ` — errores detectados: ${mis.join("; ")}` : ""}`;
        })
        .join(" | ")}. Tenlo en cuenta si sale el tema.`,
    );
  return `<contexto_del_turno>\n${lines.join("\n")}\n</contexto_del_turno>`;
}

/** Convert stored history into provider messages (only the newest message carries images). */
export async function historyToAI(rows: MessageRow[], latestImages: AIContentPart[] = []): Promise<AIMessage[]> {
  const out: AIMessage[] = [];
  for (const m of rows.slice(-40)) {
    let content = m.content;
    if (m.role === "assistant" && m.meta.quizAnswered) {
      const ans = Object.values(m.meta.quizAnswered);
      if (ans.length) content += `\n\n[El estudiante respondió la pregunta de comprobación: ${ans.map((a) => (a.correct ? "ACERTÓ" : `FALLÓ (eligió la opción ${a.choice + 1})`)).join(", ")}]`;
    }
    if (m.role === "user" && m.attachments.length) content = `${content}\n\n[El estudiante adjuntó ${m.attachments.length} imagen(es)]`;
    if (!content.trim()) continue;
    // Providers require alternating roles: merge consecutive messages of the same role.
    const prev = out[out.length - 1];
    if (prev && prev.role === m.role && typeof prev.content === "string") prev.content += `\n\n${content}`;
    else out.push({ role: m.role, content });
  }
  while (out.length && out[0].role !== "user") out.shift();
  if (latestImages.length && out.length && out[out.length - 1].role === "user") {
    const last = out[out.length - 1];
    last.content = [...latestImages, { type: "text", text: last.content as string }];
  }
  return out;
}

export async function loadAttachmentParts(attachments: { key: string; mime: string }[]): Promise<AIContentPart[]> {
  const storage = getStorage();
  const parts: AIContentPart[] = [];
  for (const a of attachments) {
    const buf = await storage.get(a.key).catch(() => null);
    if (buf) parts.push({ type: "image", mime: a.mime as "image/jpeg", data: buf.toString("base64") });
  }
  return parts;
}

/** Fallback without AI: show the passages of the notes that match the question. Honest, labelled. */
export async function localAnswer(docs: DocumentRow[], question: string) {
  if (!docs.length)
    return "El tutor necesita la IA para responder, y en este servidor todavía no está configurada (falta `ANTHROPIC_API_KEY`).\n\nMientras tanto, si abres el tutor desde unos apuntes, te puedo mostrar los fragmentos que hablan de lo que preguntas.";
  const db = await getDb();
  const q = normalizeText(question).slice(0, 300);
  const rows = await db
    .select({ documentId: schema.documentChunks.documentId, page: schema.documentChunks.page, heading: schema.documentChunks.heading, content: schema.documentChunks.content })
    .from(schema.documentChunks)
    .where(
      and(
        inArray(schema.documentChunks.documentId, docs.map((d) => d.id)),
        sql`${schema.documentChunks.search} @@ websearch_to_tsquery('spanish', ${q.split(/\s+/).filter((w) => w.length > 3).join(" or ") || q})`,
      ),
    )
    .orderBy(sql`ts_rank(${schema.documentChunks.search}, websearch_to_tsquery('spanish', ${q.split(/\s+/).filter((w) => w.length > 3).join(" or ") || q})) desc`, asc(schema.documentChunks.ord))
    .limit(3);
  const head =
    "⚙️ **Modo sin IA.** El tutor explicativo necesita la IA, que aún no está configurada en este servidor. Esto es lo que dicen tus apuntes sobre tu pregunta (búsqueda de texto, sin interpretación):";
  if (!rows.length) return `${head}\n\nNo he encontrado fragmentos que coincidan con tu pregunta. Prueba con otras palabras clave.`;
  const kindOf = new Map(docs.map((d) => [d.id, d.kind]));
  return `${head}\n\n${rows
    .map((r) => `:::apuntes\n${r.heading ? `**${r.heading}** ` : ""}[${pageLabel(kindOf.get(r.documentId) ?? "pdf", r.page)}]\n\n${truncate(r.content, 900)}\n:::`)
    .join("\n\n")}`;
}
