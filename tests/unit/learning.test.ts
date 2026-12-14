import { describe, expect, it } from "vitest";
import { bktUpdate, conceptKey, MASTERED } from "@/server/services/mastery";
import { planSessions } from "@/server/services/planner";
import { localQuestions } from "@/server/services/quizzes";
import { analyzeDocument } from "@/server/nlp/analyze";
import { SEED_DOCS } from "@/server/seed/content";

describe("Bayesian knowledge tracing", () => {
  it("rises with correct answers and falls with wrong ones", () => {
    const p0 = 0.3;
    const up = bktUpdate(p0, true);
    const down = bktUpdate(p0, false);
    expect(up).toBeGreaterThan(p0);
    expect(down).toBeLessThan(up);
  });

  it("reaches mastery after a run of correct answers, never 0 or 1", () => {
    let p = 0.3;
    for (let i = 0; i < 6; i++) p = bktUpdate(p, true);
    expect(p).toBeGreaterThanOrEqual(MASTERED);
    expect(p).toBeLessThan(1);
    for (let i = 0; i < 20; i++) p = bktUpdate(p, false);
    expect(p).toBeGreaterThan(0);
  });

  it("open questions (lower guess) give more evidence than multiple choice", () => {
    expect(bktUpdate(0.3, true, 0.05)).toBeGreaterThan(bktUpdate(0.3, true, 0.2));
  });

  it("concept keys are stable across accents and case", () => {
    expect(conceptKey("biologia", "Mitocondria")).toBe(conceptKey("biologia", "mitocóndria"));
  });
});

describe("exam study plan", () => {
  const now = new Date("2026-03-01T10:00:00");

  it("spaces sessions before the exam, densest at the end, ending in a mock exam", () => {
    const exam = new Date("2026-03-21T09:00:00");
    const s = planSessions(exam, now);
    expect(s.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < s.length; i++) expect(s[i].startsAt.getTime()).toBeGreaterThan(s[i - 1].startsAt.getTime());
    expect(s.every((x) => x.startsAt < exam && x.startsAt > now)).toBe(true);
    expect(s[0].kind).toBe("comprension");
    expect(s[s.length - 1].kind).toBe("simulacro");
    // gaps shrink as the exam approaches
    const gaps = s.slice(1).map((x, i) => x.startsAt.getTime() - s[i].startsAt.getTime());
    expect(gaps[0]).toBeGreaterThanOrEqual(gaps[gaps.length - 1]);
  });

  it("handles an exam tomorrow and an exam that already passed", () => {
    const tomorrow = planSessions(new Date("2026-03-02T09:00:00"), now);
    expect(tomorrow.length).toBe(1);
    expect(tomorrow[0].kind).toBe("simulacro");
    expect(planSessions(new Date("2026-02-20T09:00:00"), now)).toEqual([]);
  });
});

describe("local question generation (no AI)", () => {
  it("builds answerable questions grounded in the notes", () => {
    const doc = SEED_DOCS[0];
    const a = analyzeDocument(doc.title, [{ page: 1, text: doc.text }]);
    const qs = localQuestions(a, 8);
    expect(qs.length).toBeGreaterThan(2);
    for (const q of qs) {
      expect(q.concept).toBeTruthy();
      if (q.type === "mcq") {
        expect(q.options!.length).toBeGreaterThanOrEqual(3);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(new Set(q.options).size).toBe(q.options!.length);
      }
      if (q.type === "truefalse") expect(typeof q.correctBool).toBe("boolean");
      expect(q.explanation).toMatch(/p\. 1/);
    }
  });
});

describe("adaptive difficulty", () => {
  it("only adapts with enough evidence and stays within 1..5", async () => {
    const { adaptDifficulty } = await import("@/server/services/quizzes");
    expect(adaptDifficulty(3, { answered: 4, correct: 4 })).toBe(3);
    expect(adaptDifficulty(3, { answered: 10, correct: 9 })).toBe(4);
    expect(adaptDifficulty(5, { answered: 10, correct: 10 })).toBe(5);
    expect(adaptDifficulty(3, { answered: 10, correct: 3 })).toBe(2);
    expect(adaptDifficulty(1, { answered: 10, correct: 0 })).toBe(1);
    expect(adaptDifficulty(3, { answered: 10, correct: 6 })).toBe(3);
  });
});
