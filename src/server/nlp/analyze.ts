import type { OutlineNode } from "@/lib/types";
import { detectLanguage, splitSentences, wordCount } from "./text";
import { extractKeywords } from "./keywords";
import { textRank } from "./summarize";
import { findDefinitions } from "./definitions";
import { buildOutline, detectHeadings } from "./outline";

export type LocalAnalysis = {
  language: "es" | "en";
  wordCount: number;
  readingMinutes: number;
  keywords: { term: string; count: number }[];
  summary: { text: string; page: number }[];
  definitions: { term: string; definition: string; page: number }[];
  outline: OutlineNode;
  sections: { title: string; page: number; preview: string }[];
  questions: { question: string; answer: string | null; page: number; kind: "definition" | "section" | "cloze" }[];
  flashcards: { front: string; back: string; page: number; concept: string }[];
};

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Deterministic study aids built from the text alone. Nothing here is AI-generated. */
export function analyzeDocument(title: string, pages: { page: number; text: string }[]): LocalAnalysis {
  const fullText = pages.map((p) => p.text).join("\n\n");
  const sentences = pages.flatMap((p) => splitSentences(p.text).map((text) => ({ text, page: p.page })));
  const headings = detectHeadings(pages);
  const outline = buildOutline(title, headings);
  const keywords = extractKeywords(fullText, { headings: headings.map((h) => h.text), limit: 15 });
  const summary = textRank(sentences, { count: Math.min(8, Math.max(3, Math.round(sentences.length / 15))) }).map((s) => ({
    text: s.text,
    page: s.page,
  }));
  const definitions = findDefinitions(sentences).map(({ term, definition, page }) => ({ term, definition, page }));

  // Sections: text between consecutive top-level headings, for "explain in your own words" prompts.
  const sections: LocalAnalysis["sections"] = [];
  const allLines = pages.flatMap((p) => p.text.split("\n").map((line) => ({ line: line.trim(), page: p.page })));
  const topHeadings = headings.filter((h) => h.level <= Math.min(...headings.map((x) => x.level)) + 1).slice(0, 20);
  for (const h of topHeadings) {
    const idx = allLines.findIndex((l) => l.line.includes(h.text) && l.page === h.page);
    const preview = allLines
      .slice(idx + 1, idx + 8)
      .map((l) => l.line)
      .filter((l) => l.length > 30)
      .join(" ")
      .slice(0, 280);
    sections.push({ title: h.text, page: h.page, preview });
  }

  const questions: LocalAnalysis["questions"] = [];
  for (const d of definitions.slice(0, 12)) {
    questions.push({ question: `¿Qué es «${d.term}» según tus apuntes?`, answer: d.definition, page: d.page, kind: "definition" });
  }
  for (const s of sections.slice(0, 8)) {
    questions.push({ question: `Explica con tus palabras: ${s.title}`, answer: null, page: s.page, kind: "section" });
  }

  const flashcards: LocalAnalysis["flashcards"] = definitions.slice(0, 25).map((d) => ({
    front: d.term,
    back: d.definition,
    page: d.page,
    concept: d.term,
  }));
  // Cloze cards: key summary sentences with a keyword blanked out.
  const usedSentences = new Set<string>();
  for (const k of keywords.slice(0, 10)) {
    const s = sentences.find(
      (x) => !usedSentences.has(x.text) && x.text.length < 260 && new RegExp(`\\b${escapeRe(k.term)}\\b`, "i").test(x.text),
    );
    if (!s) continue;
    usedSentences.add(s.text);
    const front = s.text.replace(new RegExp(`\\b${escapeRe(k.term)}\\b`, "i"), "_____");
    if (front === s.text) continue;
    flashcards.push({ front: `Completa: ${front}`, back: k.term, page: s.page, concept: k.term });
    if (questions.length < 24)
      questions.push({ question: `Completa: ${front}`, answer: k.term, page: s.page, kind: "cloze" });
  }

  const wc = wordCount(fullText);
  return {
    language: detectLanguage(fullText),
    wordCount: wc,
    readingMinutes: Math.max(1, Math.round(wc / 200)),
    keywords: keywords.map(({ term, count }) => ({ term, count })),
    summary,
    definitions,
    outline,
    sections,
    questions,
    flashcards,
  };
}
