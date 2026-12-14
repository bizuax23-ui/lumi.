"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { removeSubscription, saveSubscription, sendPush, vapidKeys } from "@/server/push";

const Sub = z.object({
  endpoint: z.string().url().max(1000).refine((u) => u.startsWith("https://"), "Endpoint no válido"),
  keys: z.object({ p256dh: z.string().min(10).max(200), auth: z.string().min(8).max(100) }),
});

/** Public VAPID key (not secret: browsers need it to subscribe). */
export async function pushPublicKeyAction() {
  await requireUser();
  return (await vapidKeys()).publicKey;
}

export async function savePushSubscriptionAction(sub: unknown) {
  const user = await requireUser();
  const parsed = Sub.safeParse(sub);
  if (!parsed.success) return { error: "Suscripción no válida." };
  await saveSubscription(user.id, parsed.data, (await headers()).get("user-agent") ?? "");
  return { ok: true as const };
}

export async function removePushSubscriptionAction(endpoint: string) {
  const user = await requireUser();
  await removeSubscription(user.id, endpoint);
  return { ok: true as const };
}

export async function testPushAction() {
  const user = await requireUser();
  if (!rateLimit(`pushtest:${user.id}`, 5, 10 * 60_000).ok) return { error: "Espera un poco antes de volver a probar." };
  const n = await sendPush(user.id, { title: "¡Funciona! 🎉", body: "Así te avisará Lumi de tus exámenes y repasos.", url: "/planificador", tag: "test" });
  return n ? { ok: true as const, devices: n } : { error: "No hay dispositivos con notificaciones activadas." };
}
