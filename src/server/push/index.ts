import "server-only";
import webpush from "web-push";
import { eq, inArray } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { env } from "@/server/env";

type Vapid = { publicKey: string; privateKey: string };
let cached: Vapid | null = null;

/**
 * VAPID keys identify this server to the browsers' push services. They come from env vars when set,
 * otherwise they are generated once and stored server-side (app_settings), so push works out of the box.
 */
export async function vapidKeys(): Promise<Vapid> {
  if (env.vapidPublicKey && env.vapidPrivateKey) return { publicKey: env.vapidPublicKey, privateKey: env.vapidPrivateKey };
  if (cached) return cached;
  const db = await getDb();
  const read = async () => {
    const [row] = await db.select().from(schema.appSettings).where(eq(schema.appSettings.key, "vapid")).limit(1);
    return row ? (row.value as unknown as Vapid) : null;
  };
  let keys = await read();
  if (!keys) {
    const generated = webpush.generateVAPIDKeys();
    await db.insert(schema.appSettings).values({ key: "vapid", value: { ...generated } }).onConflictDoNothing();
    keys = await read(); // another instance may have won the race
  }
  cached = keys!;
  return cached;
}

export type PushPayload = { title: string; body: string; url?: string; tag?: string };

export async function saveSubscription(userId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent: string) {
  const db = await getDb();
  await db
    .insert(schema.pushSubscriptions)
    .values({ userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent: userAgent.slice(0, 200) })
    .onConflictDoUpdate({
      target: schema.pushSubscriptions.endpoint,
      set: { userId, p256dh: sub.keys.p256dh, auth: sub.keys.auth, userAgent: userAgent.slice(0, 200) },
    });
}

export async function removeSubscription(userId: string, endpoint: string) {
  const db = await getDb();
  const rows = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.endpoint, endpoint));
  const mine = rows.filter((r) => r.userId === userId).map((r) => r.id);
  if (mine.length) await db.delete(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.id, mine));
}

export async function countSubscriptions(userId: string) {
  const db = await getDb();
  const rows = await db.select({ id: schema.pushSubscriptions.id }).from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
  return rows.length;
}

/** Sends to every device of the user. Expired subscriptions (404/410) are removed. Returns devices reached. */
export async function sendPush(userId: string, payload: PushPayload): Promise<number> {
  const db = await getDb();
  const subs = await db.select().from(schema.pushSubscriptions).where(eq(schema.pushSubscriptions.userId, userId));
  if (!subs.length) return 0;
  const { publicKey, privateKey } = await vapidKeys();
  const body = JSON.stringify(payload);
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(
    subs.map(async (s) => {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, {
          TTL: 6 * 3600,
          urgency: "normal",
          vapidDetails: { subject: env.vapidSubject, publicKey, privateKey },
        });
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) gone.push(s.id);
        else console.error("[push] send failed", status ?? (e as Error).message);
      }
    }),
  );
  if (gone.length) await db.delete(schema.pushSubscriptions).where(inArray(schema.pushSubscriptions.id, gone));
  return sent;
}
