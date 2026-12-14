export type FoundDefinition = { term: string; definition: string; page: number; sentence: string };

const ART = "(?:el|la|los|las|un|una|unos|unas|lo)";
const TERM = "([A-Za-zÁÉÍÓÚÜÑáéíóúüñ][\\wÁÉÍÓÚÜÑáéíóúüñ'’ -]{1,48}?)";

const PATTERNS: { re: RegExp; termGroup: number; defGroup: number }[] = [
  // "Fotosíntesis: proceso por el cual…" / "Fotosíntesis – proceso…"
  { re: new RegExp(`^${TERM}\\s*(?::|–|—|=)\\s+(.{20,})$`, "u"), termGroup: 1, defGroup: 2 },
  // "La fotosíntesis es el proceso…"
  { re: new RegExp(`^(?:${ART}\\s+)?${TERM}\\s+(?:es|son|era|eran)\\s+((?:${ART}|aquel|aquella|aquellos|aquellas|cualquier)\\s+.{15,})$`, "iu"), termGroup: 1, defGroup: 2 },
  // "Se denomina / se llama / se conoce como X al/a la …"
  { re: new RegExp(`^se (?:denomina|llama|conoce como|define como)\\s+${TERM}\\s+(?:a|al|a la|a los|a las)\\s+(.{15,})$`, "iu"), termGroup: 1, defGroup: 2 },
  // "Llamamos X a …"
  { re: new RegExp(`^(?:llamamos|denominamos|definimos)\\s+${TERM}\\s+(?:a|al|a la|a los|a las|como)\\s+(.{15,})$`, "iu"), termGroup: 1, defGroup: 2 },
  // "X se define como …" / "X consiste en …" / "X se denomina …"
  { re: new RegExp(`^(?:${ART}\\s+)?${TERM}\\s+(?:se define como|consiste en|se refiere a|se denomina|se conoce como|significa)\\s+(.{15,})$`, "iu"), termGroup: 1, defGroup: 2 },
  // English: "Photosynthesis is the process…" / "X is defined as / refers to"
  { re: new RegExp(`^(?:the |an? )?${TERM}\\s+(?:is|are)\\s+((?:the|an?|defined as)\\s+.{15,})$`, "iu"), termGroup: 1, defGroup: 2 },
  { re: new RegExp(`^(?:the |an? )?${TERM}\\s+(?:refers to|means)\\s+(.{15,})$`, "iu"), termGroup: 1, defGroup: 2 },
];

const BAD_TERM_START = /^(esto|esta|este|eso|esa|ese|ello|aqui|alli|asi|tambien|pero|sin embargo|por (?:lo|eso|tanto)|en (?:este|esta|cambio)|it|this|that|there|he|she|they|we|i)\b/i;

function cleanTerm(t: string) {
  return t.replace(/^[-•*·\d.)\s]+/, "").replace(/\s+/g, " ").trim();
}

/** Detect sentences that look like definitions in the student's own notes. */
export function findDefinitions(sentences: { text: string; page: number }[], limit = 30): FoundDefinition[] {
  const out: FoundDefinition[] = [];
  const seen = new Set<string>();
  for (const s of sentences) {
    const sentence = s.text.replace(/\s+/g, " ").trim();
    if (sentence.length < 25 || sentence.length > 500) continue;
    for (const p of PATTERNS) {
      const m = sentence.match(p.re);
      if (!m) continue;
      const term = cleanTerm(m[p.termGroup]);
      const wordsInTerm = term.split(" ").length;
      if (term.length < 3 || wordsInTerm > 6 || BAD_TERM_START.test(term)) continue;
      if (/\d{3,}/.test(term)) continue;
      const key = term.toLowerCase();
      if (seen.has(key)) break;
      seen.add(key);
      let definition = m[p.defGroup].trim();
      definition = definition.charAt(0).toUpperCase() + definition.slice(1);
      out.push({ term: term.charAt(0).toUpperCase() + term.slice(1), definition, page: s.page, sentence });
      break;
    }
    if (out.length >= limit) break;
  }
  return out;
}
