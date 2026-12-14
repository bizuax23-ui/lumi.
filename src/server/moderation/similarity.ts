/* Near-duplicate detection (plagiarism) with MinHash over word 5-shingles. Pure, unit-tested. */
import { createHash } from "node:crypto";
import { normalizeWord, words } from "@/server/nlp/text";

const NUM_HASHES = 64;
const SHINGLE = 5;
// Deterministic hash family: h_i(x) = (a_i * x + b_i) mod p
const P = 4294967311; // prime > 2^32
const COEFFS = Array.from({ length: NUM_HASHES }, (_, i) => {
  const h = createHash("sha256").update(`lumi-minhash-${i}`).digest();
  return { a: (h.readUInt32BE(0) % (P - 1)) + 1, b: h.readUInt32BE(4) % P };
});

function hash32(s: string): number {
  // FNV-1a
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function mulmod(a: number, b: number, m: number) {
  return Number((BigInt(a) * BigInt(b)) % BigInt(m));
}

export function shingles(text: string): Set<number> {
  const ws = words(text).map(normalizeWord).filter((w) => w.length > 1);
  const out = new Set<number>();
  for (let i = 0; i + SHINGLE <= ws.length; i++) out.add(hash32(ws.slice(i, i + SHINGLE).join(" ")));
  return out;
}

export function minhash(text: string): number[] | null {
  const sh = shingles(text);
  if (sh.size < 10) return null;
  const sig = new Array<number>(NUM_HASHES).fill(Number.MAX_SAFE_INTEGER);
  for (const x of sh) {
    for (let i = 0; i < NUM_HASHES; i++) {
      const v = (mulmod(COEFFS[i].a, x, P) + COEFFS[i].b) % P;
      if (v < sig[i]) sig[i] = v;
    }
  }
  return sig;
}

/** Estimated Jaccard similarity between two MinHash signatures (0..1). */
export function similarity(a: number[] | null | undefined, b: number[] | null | undefined): number {
  if (!a || !b || a.length !== b.length) return 0;
  let eq = 0;
  for (let i = 0; i < a.length; i++) if (a[i] === b[i]) eq++;
  return eq / a.length;
}

export function contentHash(text: string): string {
  return createHash("sha256").update(words(text).map(normalizeWord).join(" ")).digest("hex");
}
