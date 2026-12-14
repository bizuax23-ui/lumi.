/**
 * Runs once per server instance. On long-running servers (desktop install, Docker, `next start`)
 * it starts the reminder dispatcher every minute. On Vercel (serverless) use /api/cron/reminders.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.VERCEL || process.env.NEXT_PHASE === "phase-production-build" || process.env.LUMI_SCHEDULER === "off") return;
  const g = globalThis as unknown as { __lumiScheduler?: boolean };
  if (g.__lumiScheduler) return;
  g.__lumiScheduler = true;
  const { dispatchReminders } = await import("@/server/services/reminders");
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      await dispatchReminders();
    } catch (e) {
      console.error("[reminders]", (e as Error).message);
    } finally {
      running = false;
    }
  };
  setTimeout(tick, 15_000).unref();
  setInterval(tick, 60_000).unref();
}
