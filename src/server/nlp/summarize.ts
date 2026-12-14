import { contentTokens } from "./text";

export type RankedSentence = { text: string; page: number; score: number; index: number };

/**
 * Extractive summary with TextRank over sentence similarity.
 * Input sentences carry their page so the summary can cite the source.
 */
export function textRank(
  sentences: { text: string; page: number }[],
  opts: { count?: number; iterations?: number; damping?: number } = {},
): RankedSentence[] {
  const count = opts.count ?? 6;
  const iterations = opts.iterations ?? 30;
  const d = opts.damping ?? 0.85;
  const candidates = sentences
    .map((s, index) => ({ ...s, index, tokens: new Set(contentTokens(s.text)) }))
    .filter((s) => s.tokens.size >= 4 && s.text.length >= 40 && s.text.length <= 450);
  const n = candidates.length;
  if (n === 0) return [];
  if (n <= count) return candidates.map((c) => ({ text: c.text, page: c.page, score: 1, index: c.index }));

  const sim: number[][] = Array.from({ length: n }, () => new Array<number>(n).fill(0));
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      let overlap = 0;
      for (const t of candidates[i].tokens) if (candidates[j].tokens.has(t)) overlap++;
      if (overlap === 0) continue;
      const v = overlap / (Math.log(candidates[i].tokens.size + 1) + Math.log(candidates[j].tokens.size + 1));
      sim[i][j] = v;
      sim[j][i] = v;
    }
  }
  const outSum = sim.map((row) => row.reduce((a, b) => a + b, 0));
  let scores = new Array<number>(n).fill(1 / n);
  for (let it = 0; it < iterations; it++) {
    const next = new Array<number>(n).fill((1 - d) / n);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        if (sim[j][i] > 0 && outSum[j] > 0) next[i] += (d * sim[j][i] * scores[j]) / outSum[j];
      }
    }
    scores = next;
  }
  // Mild lead bias: early sentences in a document tend to frame the topic.
  const ranked = candidates.map((c, i) => ({
    text: c.text,
    page: c.page,
    index: c.index,
    score: scores[i] * (1 + 0.15 * Math.max(0, 1 - c.index / Math.max(20, n))),
  }));
  return ranked
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .sort((a, b) => a.index - b.index);
}
