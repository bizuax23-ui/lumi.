import { describe, expect, it } from "vitest";
import { analyzeDocument } from "@/server/nlp/analyze";
import { splitSentences } from "@/server/nlp/text";
import { findDefinitions } from "@/server/nlp/definitions";

const NOTES = `# La célula
La célula es la unidad básica de la vida. Todos los seres vivos están formados por células.
Las células pueden ser procariotas o eucariotas según tengan o no núcleo.

## Célula procariota
Célula procariota: célula sin núcleo definido, cuyo material genético está disperso en el citoplasma.
Las bacterias son organismos formados por células procariotas.

## Célula eucariota
La célula eucariota es aquella que posee un núcleo rodeado por una membrana.
Se denomina orgánulo a cada estructura especializada del interior de la célula.
Las mitocondrias son los orgánulos encargados de la respiración celular y producen energía para la célula.
El núcleo contiene el material genético de la célula eucariota y controla su actividad.`;

describe("local NLP engine", () => {
  it("splits sentences without breaking abbreviations or decimals", () => {
    const s = splitSentences("El valor es 3.14 aprox. en la fig. 2. Después, el Sr. López habló. ¿Lo entiendes?");
    expect(s).toEqual(["El valor es 3.14 aprox. en la fig. 2.", "Después, el Sr. López habló.", "¿Lo entiendes?"]);
  });

  it("finds definitions in several Spanish patterns", () => {
    const defs = findDefinitions(splitSentences(NOTES).map((text) => ({ text, page: 1 })));
    const terms = defs.map((d) => d.term.toLowerCase());
    expect(terms).toContain("célula");
    expect(terms).toContain("célula procariota");
    expect(terms).toContain("célula eucariota");
    expect(terms).toContain("orgánulo");
  });

  it("builds outline, keywords, summary, questions and flashcards", () => {
    const a = analyzeDocument("La célula", [{ page: 1, text: NOTES }]);
    expect(a.language).toBe("es");
    expect(a.outline.children?.[0]?.label).toBe("La célula");
    expect(a.outline.children?.[0]?.children?.map((c) => c.label)).toEqual(["Célula procariota", "Célula eucariota"]);
    expect(a.keywords.length).toBeGreaterThan(2);
    expect(a.summary.length).toBeGreaterThan(0);
    expect(a.flashcards.length).toBeGreaterThan(2);
    expect(a.questions.some((q) => q.kind === "definition")).toBe(true);
  });
});
