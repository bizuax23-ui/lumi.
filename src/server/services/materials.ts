import "server-only";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb, schema } from "@/server/db";
import type { DocumentRow } from "@/server/db/schema";
import { requireAI, engineLabel, AIError } from "@/server/ai";
import { PEDAGOGY, GROUNDING, learnerProfile, documentBlock } from "@/server/ai/prompts";
import type { SessionUser } from "@/server/auth/session";
import { documentContextFor } from "./documents";
import { recordEvent } from "./events";
import {
  SummarySchema,
  SectionsSchema,
  ConceptsSchema,
  OutlineSchema,
  QuestionsSchema,
  FlashcardsSchema,
  ExamplesSchema,
  StudyGuideSchema,
  type AIMaterialKind,
} from "@/lib/material-schemas";

type Spec = { schema: z.ZodType; task: string; maxTokens: number; effort: "low" | "medium" | "high" };

const SPECS: Record<AIMaterialKind, Spec> = {
  summary: {
    schema: SummarySchema,
    maxTokens: 6000,
    effort: "medium",
    task: `Haz un resumen de estos apuntes. El resumen detallado debe seguir la estructura de los apuntes, conservar las definiciones importantes con su terminología y citar páginas. En "extra", añade solo información complementaria realmente útil que no esté en los apuntes (o null).`,
  },
  sections: {
    schema: SectionsSchema,
    maxTokens: 16000,
    effort: "medium",
    task: `Divide los apuntes en sus secciones naturales (normalmente 3-10) siguiendo su orden. Para cada una: qué dicen los apuntes (fiel), una explicación desde cero muy clara, una analogía cotidiana, un ejemplo concreto, un error típico y una pregunta rápida para comprobar que se ha entendido.`,
  },
  concepts: {
    schema: ConceptsSchema,
    maxTokens: 8000,
    effort: "low",
    task: `Extrae los conceptos clave (8-25) con su definición. Si el concepto se define en los apuntes, usa esa definición (source "apuntes") y su página. Si es un término importante que los apuntes usan sin definir, defínelo tú (source "complementario"). Indica con qué otros conceptos de la lista se relaciona.`,
  },
  outline: {
    schema: OutlineSchema,
    maxTokens: 6000,
    effort: "medium",
    task: `Construye un mapa conceptual jerárquico del tema: un nodo central, 3-7 ramas principales, y sus subramas (máximo 3 niveles). Etiquetas cortas (1-6 palabras); usa "note" para una aclaración breve. Añade relaciones transversales importantes entre ramas en "links".`,
  },
  questions: {
    schema: QuestionsSchema,
    maxTokens: 8000,
    effort: "medium",
    task: `Crea 10-15 preguntas de comprensión variadas (comprensión, aplicación, relación entre conceptos y razonamiento), de dificultad progresiva, con su respuesta modelo basada en los apuntes. Evita preguntas de memoria pura salvo las imprescindibles.`,
  },
  flashcards: {
    schema: FlashcardsSchema,
    maxTokens: 8000,
    effort: "low",
    task: `Crea 15-40 flashcards para repaso espaciado. Una idea por tarjeta. Anverso breve (pregunta concreta o término), reverso conciso y exacto según los apuntes. Incluye definiciones, relaciones causa-efecto, fórmulas y datos clave. Evita tarjetas ambiguas.`,
  },
  examples: {
    schema: ExamplesSchema,
    maxTokens: 10000,
    effort: "medium",
    task: `Crea 5-10 ejemplos explicativos que hagan tangibles los conceptos más difíciles de los apuntes: situaciones cotidianas o problemas concretos resueltos paso a paso.`,
  },
  study_guide: {
    schema: StudyGuideSchema,
    maxTokens: 6000,
    effort: "medium",
    task: `Diseña una guía de estudio personalizada para dominar estos apuntes: objetivos, requisitos previos, 4-8 pasos ordenados con minutos estimados y actividades de estudio activo (recuperación activa, autoexplicación, práctica espaciada, intercalada), preguntas de autoevaluación y errores frecuentes.`,
  },
};

export async function getMaterials(docId: string) {
  const db = await getDb();
  return db.select().from(schema.materials).where(eq(schema.materials.documentId, docId));
}

export async function generateMaterial(doc: DocumentRow, kind: AIMaterialKind, user: SessionUser) {
  const spec = SPECS[kind];
  if (!spec) throw new AIError("Tipo de material no válido.", "invalid_output");
  const ai = requireAI();
  if (doc.status !== "ready") throw new AIError("El documento todavía no está listo.", "invalid_output");
  const db = await getDb();

  // Mark as generating (keeps any previous content until the new one is ready).
  await db
    .insert(schema.materials)
    .values({ documentId: doc.id, kind, status: "generating", engine: engineLabel(ai) })
    .onConflictDoUpdate({
      target: [schema.materials.documentId, schema.materials.kind],
      set: { status: "generating", error: "", updatedAt: new Date() },
    });

  try {
    const ctx = await documentContextFor(doc, `${doc.title} ${(doc.keywords ?? []).join(" ")}`, 150_000);
    const content = await ai.json({
      system: `${PEDAGOGY}\n\n${GROUNDING}\n\nTu tarea ahora es crear material de estudio a partir de los apuntes del estudiante. Responde solo con el JSON pedido.`,
      prompt: `${learnerProfile(user)}\n\n${documentBlock(doc, ctx.text, ctx.mode)}\n\nTarea: ${spec.task}`,
      schema: spec.schema,
      maxTokens: spec.maxTokens,
      effort: spec.effort,
    });
    const [row] = await db
      .update(schema.materials)
      .set({ status: "ready", engine: engineLabel(ai), content, error: "", updatedAt: new Date() })
      .where(and(eq(schema.materials.documentId, doc.id), eq(schema.materials.kind, kind)))
      .returning();
    await recordEvent(user.id, "material_generated", { subject: doc.subject, detail: { documentId: doc.id, kind } });
    return row;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Error al generar.";
    await db
      .update(schema.materials)
      .set({ status: "failed", error: message.slice(0, 500), updatedAt: new Date() })
      .where(and(eq(schema.materials.documentId, doc.id), eq(schema.materials.kind, kind)));
    throw err;
  }
}
