import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { dispatchReminders } from "@/server/services/reminders";
import { jsonError } from "@/server/http";

export const maxDuration = 60;

/**
 * Reminder dispatcher for serverless hosting (Vercel Cron, Supabase pg_cron, cron-job.org…).
 * Call every 5–15 minutes with `Authorization: Bearer $CRON_SECRET`. Self-hosted and desktop installs
 * don't need it: the server runs the dispatcher itself every minute (src/instrumentation.ts).
 */
export async function GET(req: Request) {
  if (!env.cronSecret) return jsonError("No encontrado.", 404);
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(env.cronSecret);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return jsonError("No autorizado.", 401);
  const result = await dispatchReminders();
  return Response.json({ ok: true, ...result });
}
