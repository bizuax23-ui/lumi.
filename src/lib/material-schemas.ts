/* Zod schemas for AI-generated study materials (structured outputs). Shared types for the UI. */
import { z } from "zod";

const page = z.number().int().nullable().describe("Número de página/diapositiva/foto de los apuntes de donde sale, o null");

export const SummarySchema = z.object({
  tldr: z.string().describe("Una sola frase que capture la idea central"),
  short: z.string().describe("Resumen breve de 3-5 frases, en palabras sencillas"),
  detailed: z
    .string()
    .describe("Resumen detallado en Markdown con encabezados ###, listas y citas de página como [p. 3]. Fiel a los apuntes."),
  keyPoints: z.array(z.object({ text: z.string(), page })).describe("5-10 ideas clave"),
  extra: z
    .string()
    .nullable()
    .describe("Información complementaria útil que NO aparece en los apuntes (o null). Debe ser correcta y breve."),
});

export const SectionsSchema = z.object({
  sections: z.array(
    z.object({
      title: z.string(),
      pages: z.string().describe("Páginas que abarca, p. ej. 'p. 2-3'"),
      inYourNotes: z.string().describe("Qué dicen exactamente los apuntes en esta sección (fiel, conservando su terminología)"),
      simple: z.string().describe("Explicación desde cero, en pasos pequeños y lenguaje sencillo (Markdown)"),
      analogy: z.string().nullable().describe("Analogía de la vida cotidiana"),
      example: z.string().nullable().describe("Ejemplo concreto resuelto o ilustrativo"),
      watchOut: z.string().nullable().describe("Error típico o confusión frecuente"),
      check: z.object({ question: z.string(), answer: z.string() }).describe("Pregunta rápida para comprobar la comprensión"),
    }),
  ),
});

export const ConceptsSchema = z.object({
  concepts: z.array(
    z.object({
      term: z.string(),
      definition: z.string().describe("Definición; si está en los apuntes, respeta su redacción y terminología"),
      source: z.enum(["apuntes", "complementario"]).describe("'apuntes' si la definición sale de los apuntes"),
      page,
      example: z.string().nullable(),
      related: z.array(z.string()).describe("Otros términos de esta lista con los que se relaciona"),
    }),
  ),
});

const leaf = z.object({ label: z.string(), note: z.string().nullable(), page });
export const OutlineSchema = z.object({
  root: z.string().describe("Tema central"),
  branches: z.array(
    z.object({
      label: z.string(),
      note: z.string().nullable(),
      page,
      children: z.array(
        z.object({ label: z.string(), note: z.string().nullable(), page, children: z.array(leaf) }),
      ),
    }),
  ),
  links: z
    .array(z.object({ from: z.string(), to: z.string(), label: z.string() }))
    .describe("Relaciones transversales importantes entre nodos de ramas distintas"),
});

export const QuestionsSchema = z.object({
  questions: z.array(
    z.object({
      question: z.string(),
      answer: z.string().describe("Respuesta modelo, basada en los apuntes"),
      kind: z.enum(["comprension", "aplicacion", "relacion", "razonamiento"]),
      difficulty: z.enum(["facil", "media", "dificil"]),
      page,
    }),
  ),
});

export const FlashcardsSchema = z.object({
  cards: z.array(
    z.object({
      front: z.string().describe("Pregunta o término (corto)"),
      back: z.string().describe("Respuesta concisa (1-3 frases)"),
      concept: z.string().describe("Concepto que evalúa"),
      page,
    }),
  ),
});

export const ExamplesSchema = z.object({
  examples: z.array(
    z.object({
      concept: z.string(),
      title: z.string(),
      scenario: z.string().describe("Situación cotidiana o problema concreto"),
      explanation: z.string().describe("Cómo se aplica el concepto, paso a paso (Markdown)"),
      page,
    }),
  ),
});

export const StudyGuideSchema = z.object({
  overview: z.string().describe("Qué vas a aprender y por qué importa (2-3 frases)"),
  goals: z.array(z.string()).describe("Objetivos de aprendizaje concretos"),
  prerequisites: z.array(z.string()).describe("Lo que conviene saber antes"),
  steps: z.array(
    z.object({
      title: z.string(),
      minutes: z.number().int(),
      what: z.string().describe("Qué estudiar en este paso"),
      activities: z.array(z.string()).describe("Actividades activas: explicar en voz alta, hacer flashcards, resolver X…"),
      concepts: z.array(z.string()),
    }),
  ),
  selfCheck: z.array(z.string()).describe("Preguntas para autoevaluarse al final"),
  commonMistakes: z.array(z.string()),
});

export type SummaryContent = z.infer<typeof SummarySchema>;
export type SectionsContent = z.infer<typeof SectionsSchema>;
export type ConceptsContent = z.infer<typeof ConceptsSchema>;
export type OutlineContent = z.infer<typeof OutlineSchema>;
export type QuestionsContent = z.infer<typeof QuestionsSchema>;
export type FlashcardsContent = z.infer<typeof FlashcardsSchema>;
export type ExamplesContent = z.infer<typeof ExamplesSchema>;
export type StudyGuideContent = z.infer<typeof StudyGuideSchema>;

export const AI_MATERIALS = ["summary", "sections", "concepts", "outline", "questions", "flashcards", "examples", "study_guide"] as const;
export type AIMaterialKind = (typeof AI_MATERIALS)[number];

export const MATERIAL_LABELS: Record<AIMaterialKind, string> = {
  summary: "Resumen",
  sections: "Explicación por secciones",
  concepts: "Conceptos clave",
  outline: "Mapa conceptual",
  questions: "Preguntas de comprensión",
  flashcards: "Flashcards",
  examples: "Ejemplos explicativos",
  study_guide: "Guía de estudio",
};
