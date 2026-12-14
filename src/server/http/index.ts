import "server-only";
import { NextResponse } from "next/server";
import { getApiUser, type SessionUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { AIError } from "@/server/ai/provider";

export function jsonError(message: string, status = 400, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

/** Shared guard for API routes: auth + optional per-user rate limit. */
export async function apiGuard(
  limit?: { bucket: string; max: number; windowMs: number },
): Promise<{ user: SessionUser; error?: never } | { user?: never; error: NextResponse }> {
  const user = await getApiUser();
  if (!user) return { error: jsonError("Necesitas iniciar sesión.", 401) };
  if (limit) {
    const rl = rateLimit(`${limit.bucket}:${user.id}`, limit.max, limit.windowMs);
    if (!rl.ok)
      return { error: jsonError(`Has hecho muchas peticiones seguidas. Prueba de nuevo en ${rl.retryAfterSec} s.`, 429) };
  }
  return { user };
}

export function aiErrorResponse(err: unknown) {
  if (err instanceof AIError) {
    const status = err.code === "unavailable" ? 503 : err.code === "rate_limit" ? 429 : err.code === "auth" ? 502 : 502;
    return jsonError(err.message, status, { code: err.code });
  }
  console.error(err);
  return jsonError(err instanceof Error ? err.message : "Error inesperado.", 500);
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
