import { isStopword, normalizeWord, splitSentences, words } from "./text";

export type Keyword = { term: string; score: number; count: number };

/**
 * RAKE-style keyphrase extraction: candidate phrases are runs of content words;
 * a word's score is degree/frequency; a phrase scores the sum of its words.
 * Boosted when the phrase appears in a heading. Returns the most common surface form.
 */
export function extractKeywords(text: string, opts: { headings?: string[]; limit?: number } = {}): Keyword[] {
  const limit = opts.limit ?? 15;
  const phrases: string[][] = [];
  const surface = new Map<string, Map<string, number>>();

  for (const sentence of splitSentences(text)) {
    let current: string[] = [];
    let currentSurface: string[] = [];
    const flush = () => {
      if (current.length > 0 && current.length <= 4) {
        phrases.push(current);
        const key = current.join(" ");
        const surf = currentSurface.join(" ");
        const m = surface.get(key) ?? new Map<string, number>();
        m.set(surf, (m.get(surf) ?? 0) + 1);
        surface.set(key, m);
      }
      current = [];
      currentSurface = [];
    };
    for (const w of words(sentence)) {
      const n = normalizeWord(w);
      if (n.length < 3 || isStopword(n) || /^\d+$/.test(n)) {
        flush();
      } else {
        current.push(n);
        currentSurface.push(w);
      }
    }
    flush();
  }

  const freq = new Map<string, number>();
  const degree = new Map<string, number>();
  for (const p of phrases) {
    for (const w of p) {
      freq.set(w, (freq.get(w) ?? 0) + 1);
      degree.set(w, (degree.get(w) ?? 0) + p.length - 1);
    }
  }
  const wordScore = (w: string) => ((degree.get(w) ?? 0) + (freq.get(w) ?? 0)) / (freq.get(w) ?? 1);

  const headingText = normalizeWord((opts.headings ?? []).join(" "));
  const phraseStats = new Map<string, { score: number; count: number }>();
  for (const p of phrases) {
    const key = p.join(" ");
    const prev = phraseStats.get(key);
    if (prev) {
      prev.count++;
      continue;
    }
    let score = p.reduce((acc, w) => acc + wordScore(w), 0);
    if (headingText && headingText.includes(key)) score *= 1.6;
    phraseStats.set(key, { score, count: 1 });
  }

  const ranked = [...phraseStats.entries()]
    // Single words must be repeated to count; long one-off phrases are usually noise.
    .filter(([k, v]) => (k.includes(" ") ? v.count >= 1 : v.count >= 2))
    .map(([key, v]) => ({ key, score: v.score * Math.log2(1 + v.count), count: v.count }))
    .sort((a, b) => b.score - a.score);

  const result: Keyword[] = [];
  const seen = new Set<string>();
  for (const r of ranked) {
    if (result.length >= limit) break;
    // Skip phrases fully contained in a better-ranked phrase.
    if ([...seen].some((s) => s.includes(r.key) || r.key.includes(s))) continue;
    seen.add(r.key);
    const forms = surface.get(r.key)!;
    const best = [...forms.entries()].sort((a, b) => b[1] - a[1])[0][0];
    result.push({ term: best, score: Math.round(r.score * 100) / 100, count: r.count });
  }
  return result;
}
