/* Pure text utilities for the local (non-AI) analysis engine. */

export const STOPWORDS_ES = new Set(
  `a al algo algun alguna algunas alguno algunos ante antes aquel aquella aquellas aquello aquellos aqui asi aun aunque bajo bien cada casi como con contra cual cuales cualquier cuando cuanto de del desde donde dos durante e el ella ellas ello ellos en entre era eran es esa esas ese eso esos esta estaba estado estan estar estas este esto estos fue fueron ha habia han hasta hay la las le les lo los mas me mi mientras muy nada ni no nos nosotros o otra otras otro otros para pero poco por porque pues que quien quienes se sea sean segun ser si sido siempre sin sino sobre son su sus tal tambien tan tanto te tiene tienen todo todos tras tu tus un una unas uno unos y ya yo cuya cuyo cuyos cuyas dicho dicha esto mismo misma mismos mismas otro puede pueden debe deben hacer hace hacen asi entonces ademas solo vez veces cada tipo forma parte manera ejemplo etc decir dice tener tiene puede podemos vamos sera seran estaba estaban fue sido siendo habia hubo sea cual tanto menos mucho muchos mucha muchas cosa cosas`.split(
    /\s+/,
  ),
);

export const STOPWORDS_EN = new Set(
  `a about above after again against all am an and any are as at be because been before being below between both but by can could did do does doing down during each few for from further had has have having he her here hers him his how i if in into is it its itself just me more most my no nor not of off on once only or other our ours out over own same she should so some such than that the their theirs them then there these they this those through to too under until up very was we were what when where which while who whom why will with would you your yours also may might must shall one two`.split(
    /\s+/,
  ),
);

export function stripAccents(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "");
}

export function normalizeWord(w: string) {
  return stripAccents(w.toLowerCase());
}

export function isStopword(normalized: string) {
  return STOPWORDS_ES.has(normalized) || STOPWORDS_EN.has(normalized);
}

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;

export function words(text: string): string[] {
  return text.match(WORD_RE) ?? [];
}

export function contentTokens(text: string): string[] {
  return words(text)
    .map(normalizeWord)
    .filter((w) => w.length > 2 && !isStopword(w) && !/^\d+$/.test(w));
}

export function detectLanguage(text: string): "es" | "en" {
  const ws = words(text.slice(0, 5000)).map(normalizeWord);
  let es = 0;
  let en = 0;
  for (const w of ws) {
    if (STOPWORDS_ES.has(w)) es++;
    if (STOPWORDS_EN.has(w)) en++;
  }
  return en > es * 1.3 ? "en" : "es";
}

const ABBREVIATIONS = ["sr", "sra", "dr", "dra", "etc", "ej", "p", "pp", "pág", "fig", "aprox", "núm", "vol", "cap", "art", "e.g", "i.e", "vs", "a.c", "d.c", "s"];

/** Sentence splitter tolerant to abbreviations, decimals and bullet lists. */
export function splitSentences(text: string): string[] {
  const lines = text.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const out: string[] = [];
  for (const line of lines) {
    // Bullet lines and short heading-like lines are their own "sentence".
    if (/^([-•*·▪●]|\d+[.)]|[a-z][.)])\s+/.test(line) || (line.length < 80 && !/[.!?]$/.test(line))) {
      out.push(line.replace(/^([-•*·▪●])\s+/, ""));
      continue;
    }
    let start = 0;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch !== "." && ch !== "!" && ch !== "?" && ch !== "…") continue;
      const next = line[i + 1];
      if (next !== undefined && next !== " " && next !== '"' && next !== "”" && next !== ")") continue;
      if (ch === ".") {
        const before = line.slice(start, i).split(/\s+/).pop()?.toLowerCase() ?? "";
        if (ABBREVIATIONS.includes(before.replace(/\.$/, ""))) continue;
        if (/^\d+$/.test(before) && /\d/.test(line[i + 2] ?? "")) continue;
        if (before.length === 1 && /[a-záéíóú]/i.test(before)) continue; // initials
      }
      const after = line.slice(i + 1).trimStart();
      if (after && !/^[A-ZÁÉÍÓÚÑ¿¡"“(0-9]/.test(after)) continue;
      const s = line.slice(start, i + 1).trim();
      if (s) out.push(s);
      start = i + 1;
    }
    const tail = line.slice(start).trim();
    if (tail) out.push(tail);
  }
  return out;
}

export function wordCount(text: string) {
  return words(text).length;
}
