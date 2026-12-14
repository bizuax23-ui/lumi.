import { timingSafeEqual } from "node:crypto";
import { env } from "@/server/env";
import { dispatchReminders } from "@/server/services/reminders";
import { jsonError } from "@/server/http";
import { rateLimit } from "@/server/auth/rate-limit";

export const maxDuration = 60;

/**
 * Reminder dispatcher for serverless hosting (Vercel Cron, Supabase pg_cron, cron-job.org…).
 * Call every 5–15 minutes with `Authorization: Bearer $CRON_SECRET`. Self-hosted and desktop installs
 * don't need it: the server runs the dispatcher itself every minute (src/instrumentation.ts).
 */
export async function GET(req: Request) {
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(env.cronSecret);
  const bySecret = env.cronSecret && given.length === expected.length && timingSafeEqual(given, expected);
  // Vercel Cron works without configuring anything. Triggering early is harmless: every reminder is
  // claimed once and only sent when due; the global rate limit keeps it cheap.
  const byVercelCron = !env.cronSecret && !!process.env.VERCEL && (req.headers.get("user-agent") ?? "").startsWith("vercel-cron");
  if (!bySecret && !byVercelCron) return jsonError("No autorizado.", 401);
  if (!rateLimit("cron:reminders", 2, 60_000).ok) return jsonError("Demasiadas peticiones.", 429);
  const result = await dispatchReminders();
  return Response.json({ ok: true, ...result });
}
