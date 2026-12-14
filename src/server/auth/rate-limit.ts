import "server-only";

/**
 * Fixed-window in-memory rate limiter.
 * Good enough for a single instance / development. For multi-instance production,
 * swap the store for Redis/Upstash behind the same `rateLimit()` signature.
 */
type Bucket = { count: number; resetAt: number };
const g = globalThis as unknown as { __lumiRate?: Map<string, Bucket> };
const store: Map<string, Bucket> = g.__lumiRate ?? (g.__lumiRate = new Map());

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const b = store.get(key);
  if (!b || b.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    if (store.size > 10_000) {
      for (const [k, v] of store) if (v.resetAt <= now) store.delete(k);
    }
    return { ok: true, retryAfterSec: 0 };
  }
  b.count += 1;
  if (b.count > limit) return { ok: false, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
  return { ok: true, retryAfterSec: 0 };
}
