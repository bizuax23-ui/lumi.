"use server";
import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { and, eq, ne, sql } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { requireUser, destroySession, hashToken, SESSION_COOKIE } from "@/server/auth/session";
import { getDb, schema } from "@/server/db";
import { hashPassword, validatePasswordStrength, verifyPassword } from "@/server/auth/password";
import { rateLimit } from "@/server/auth/rate-limit";
import { checkText } from "@/server/moderation/text";
import { getStorage } from "@/server/storage";
import { isLevel, isSubject } from "@/lib/subjects";
import type { UserPrefs } from "@/lib/types";

const Profile = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_.]{3,24}$/, "De 3 a 24 caracteres: letras, números, punto o guion bajo."),
  bio: z.string().trim().max(240).default(""),
  level: z.string().refine(isLevel, "Nivel no válido."),
  grade: z.string().trim().max(40).default(""),
  school: z.string().trim().max(80).default(""),
  subjects: z.array(z.string().refine(isSubject)).max(12),
  dailyGoalMinutes: z.number().int().min(5).max(240),
  avatarColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});

export async function updateProfileAction(input: z.input<typeof Profile>) {
  const user = await requireUser();
  const parsed = Profile.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const d = parsed.data;
  if (checkText(`${d.name} ${d.username} ${d.bio}`).block) return { error: "El perfil contiene lenguaje no permitido." };
  const db = await getDb();
  const [taken] = await db
    .select({ id: schema.users.id })
    .from(schema.users)
    .where(and(eq(schema.users.username, d.username), ne(schema.users.id, user.id)))
    .limit(1);
  if (taken) return { error: "Ese nombre de usuario ya está cogido." };
  await db.update(schema.users).set(d).where(eq(schema.users.id, user.id));
  refresh();
  return { ok: true as const };
}

const Prefs = z.object({
  theme: z.enum(["light", "dark", "system"]).optional(),
  explanationStyle: z.enum(["equilibrado", "visual", "ejemplos", "pasos"]).optional(),
  voiceRate: z.number().min(0.5).max(2).optional(),
  readableFont: z.boolean().optional(),
  notifications: z.boolean().optional(),
  dailyReminder: z.boolean().optional(),
  reminderHour: z.number().int().min(0).max(23).optional(),
  emailReminders: z.boolean().optional(),
});

export async function updatePrefsAction(prefs: UserPrefs) {
  const user = await requireUser();
  const parsed = Prefs.safeParse(prefs);
  if (!parsed.success) return { error: "Preferencias no válidas." };
  const db = await getDb();
  await db
    .update(schema.users)
    .set({ prefs: sql`${schema.users.prefs} || ${JSON.stringify(parsed.data)}::jsonb` })
    .where(eq(schema.users.id, user.id));
  return { ok: true as const };
}

export async function changePasswordAction(current: string, next: string) {
  const user = await requireUser();
  if (!rateLimit(`pw:${user.id}`, 5, 15 * 60_000).ok) return { error: "Demasiados intentos. Espera unos minutos." };
  const weak = validatePasswordStrength(next);
  if (weak) return { error: weak };
  const db = await getDb();
  const [row] = await db.select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, user.id));
  if (!row || !(await verifyPassword(current, row.hash))) return { error: "La contraseña actual no es correcta." };
  await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, user.id));
  // Sign out every other device.
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  const currentId = hashToken(token);
  await db.delete(schema.sessions).where(and(eq(schema.sessions.userId, user.id), ne(schema.sessions.id, currentId)));
  return { ok: true as const };
}

export async function logoutEverywhereAction() {
  const user = await requireUser();
  const db = await getDb();
  await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/entrar");
}

/** GDPR-style erasure: deletes the account, everything that cascades from it, and all stored files. */
export async function deleteAccountAction(password: string, confirmation: string) {
  const user = await requireUser();
  if (confirmation.trim().toUpperCase() !== "BORRAR") return { error: "Escribe BORRAR para confirmar." };
  if (!rateLimit(`del:${user.id}`, 5, 15 * 60_000).ok) return { error: "Demasiados intentos. Espera unos minutos." };
  const db = await getDb();
  const [row] = await db.select({ hash: schema.users.passwordHash }).from(schema.users).where(eq(schema.users.id, user.id));
  if (!row || !(await verifyPassword(password, row.hash))) return { error: "La contraseña no es correcta." };
  try {
    await getStorage().removePrefix(user.id);
  } catch (e) {
    console.error("[account] storage cleanup failed", e);
  }
  await db.delete(schema.users).where(eq(schema.users.id, user.id));
  await destroySession().catch(() => {});
  redirect("/?cuenta=borrada");
}
