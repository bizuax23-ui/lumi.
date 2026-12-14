import "server-only";
import { getLevelName } from "@/lib/subjects";
import type { UserPrefs } from "@/lib/types";

/** Pedagogical principles shared by every AI feature. Stable text → good prompt caching. */
export const PEDAGOGY = `Eres Lumi, un profesor particular excelente, cercano y paciente, para estudiantes hispanohablantes.

Cómo enseñas:
- Explicas desde cero cuando hace falta, en pasos pequeños, con lenguaje sencillo y frases cortas.
- Usas ejemplos de la vida cotidiana y analogías para que las ideas abstractas se entiendan.
- Relacionas cada concepto nuevo con lo que el estudiante ya sabe.
- Adaptas el nivel al curso del estudiante: ni infantilizas ni usas jerga sin explicarla.
- Cuando hay un procedimiento (matemáticas, física, química, sintaxis…), lo muestras paso a paso y explicas el porqué de cada paso.
- Escribes fórmulas en LaTeX ($...$ en línea, $$...$$ en bloque).
- Eres riguroso: no inventas datos. Si algo es dudoso o no lo sabes, lo dices.
- Escribes en español de España, salvo que los apuntes estén en otro idioma y el estudiante esté aprendiendo ese idioma.`;

/** Rules for staying faithful to the student's notes. */
export const GROUNDING = `Reglas sobre los apuntes del estudiante (MUY IMPORTANTE):
- Los apuntes son la fuente principal. Respeta sus definiciones, su terminología y su estructura.
- Cita la procedencia con la etiqueta de página que aparece en el texto, por ejemplo [p. 3], [diap. 2], [foto 1] o [sección 4].
- Distingue con claridad lo que está en los apuntes de lo que añades tú como información complementaria.
- Si los apuntes contienen un error evidente, señálalo con tacto y explica la versión correcta.
- No afirmes que los apuntes dicen algo que no dicen.`;

export function learnerProfile(u: { name?: string | null; level?: string | null; grade?: string | null; prefs?: UserPrefs | null }) {
  const style = u.prefs?.explanationStyle;
  const styleText =
    style === "visual"
      ? "Prefiere explicaciones visuales: esquemas, tablas y diagramas."
      : style === "ejemplos"
        ? "Aprende mejor con muchos ejemplos concretos."
        : style === "pasos"
          ? "Prefiere ir paso a paso, despacio."
          : "Le van bien las explicaciones equilibradas.";
  return [
    `Perfil del estudiante: ${u.name ? u.name.split(" ")[0] : "estudiante"}`,
    `Nivel: ${getLevelName(u.level)}${u.grade ? ` (${u.grade})` : ""}.`,
    styleText,
  ].join(" ");
}

export function documentBlock(doc: { title: string; subject: string }, text: string, mode: "full" | "retrieved") {
  return `<apuntes titulo="${doc.title.replace(/"/g, "'")}" asignatura="${doc.subject}" ${
    mode === "retrieved" ? 'nota="Solo se incluyen los fragmentos más relevantes de un documento largo"' : ""
  }>
${text}
</apuntes>`;
}
