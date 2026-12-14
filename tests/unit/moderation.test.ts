import { describe, expect, it } from "vitest";
import { checkText } from "@/server/moderation/text";
import { contentHash, minhash, similarity } from "@/server/moderation/similarity";
import { SEED_DOCS } from "@/server/seed/content";

describe("text moderation", () => {
  it("lets normal study content through", () => {
    for (const d of SEED_DOCS) expect(checkText(d.text).block).toBe(false);
  });

  it("flags personal data without blocking", () => {
    const r = checkText("Escríbeme a lucia.martin@example.com o al 612 345 678 para pasarte los apuntes");
    expect(r.block).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/datos personales/);
  });

  it("flags link spam", () => {
    const r = checkText("https://a.example https://b.example https://c.example https://d.example compra ya");
    expect(r.reasons.join(" ")).toMatch(/spam/);
  });
});

describe("near-duplicate detection (anti-plagiarism)", () => {
  const original = SEED_DOCS[2].text;

  it("scores an identical copy as 1 and unrelated notes near 0", () => {
    const a = minhash(original);
    expect(similarity(a, minhash(original))).toBe(1);
    expect(similarity(a, minhash(SEED_DOCS[1].text))).toBeLessThan(0.1);
  });

  it("detects a lightly edited copy", () => {
    const edited = original.replace("Revolución Francesa", "revolucion francesa").replace(/1789/g, "1789 ").replace("Causas", "Las causas");
    expect(similarity(minhash(original), minhash(edited))).toBeGreaterThan(0.75);
  });

  it("returns null signature for very short texts and handles nulls", () => {
    expect(minhash("hola mundo")).toBeNull();
    expect(similarity(null, minhash(original))).toBe(0);
  });

  it("content hash ignores case and whitespace differences", () => {
    expect(contentHash("La  célula\nes la unidad")).toBe(contentHash("la célula es la unidad"));
  });
});
