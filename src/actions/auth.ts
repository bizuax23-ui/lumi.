"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, schema } from "@/server/db";
import { hashPassword, verifyPassword, validatePasswordStrength } from "@/server/auth/password";
import { createSession, destroySession, requireUser } from "@/server/auth/session";
import { rateLimit } from "@/server/auth/rate-limit";
import { env } from "@/server/env";
import { slugify } from "@/lib/utils";
import { isLevel, isSubject } from "@/lib/subjects";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; ok?: boolean } | undefined;

const AVATAR_COLORS = ["#7A52FF", "#FF6FB5", "#1F9BFF", "#12C08A", "#FF7A6B", "#F59E0B", "#8B5CF6", "#0EA5E9"];

async function clientKey() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

function safeNext(next: unknown): string {
  const s = typeof next === "string" ? next : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/inicio";
}

async function uniqueUsername(base: string): Promise<string> {
  const db = await getDb();
  const root = slugify(base).replace(/-/g, "").slice(0, 18) || "estudiante";
  for (let i = 0; i < 20; i++) {
    const candidate = i === 0 ? root : `${root}${Math.floor(Math.random() * 9000 + 100)}`;
    const exists = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.username, candidate))
      .limit(1);
    if (exists.length === 0) return candidate;
  }
  return `${root}${Date.now().toString(36)}`;
}

const signupSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre.").max(60),
  email: z.string().trim().toLowerCase().email("Email no válido.").max(200),
  password: z.string(),
  terms: z.literal("on", { message: "Debes aceptar las condiciones y la política de privacidad." }),
});

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const rl = rateLimit(`signup:${await clientKey()}`, 8, 60 * 60_000);
  if (!rl.ok) return { error: `Demasiados intentos. Vuelve a probar en ${Math.ceil(rl.retryAfterSec / 60)} min.` };

  const parsed = signupSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
    return { fieldErrors };
  }
  const { name, email, password } = parsed.data;
  const pwError = validatePasswordStrength(password);
  if (pwError) return { fieldErrors: { password: pwError } };

  const db = await getDb();
  const existing = await db.select({ id: schema.users.id }).from(schema.users).where(eq(schema.users.email, email));
  if (existing.length > 0) return { fieldErrors: { email: "Ya existe una cuenta con este email." } };

  const [user] = await db
    .insert(schema.users)
    .values({
      email,
      name,
      passwordHash: await hashPassword(password),
      username: await uniqueUsername(name),
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      role: env.adminEmails.includes(email) ? "admin" : "student",
    })
    .returning({ id: schema.users.id });

  await createSession(user.id);
  redirect("/bienvenida");
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email no válido."),
  password: z.string().min(1, "Escribe tu contraseña."),
  next: z.string().optional(),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] = issue.message;
    return { fieldErrors };
  }
  const { email, password, next } = parsed.data;
  const ip = await clientKey();
  const rl1 = rateLimit(`login:${ip}`, 30, 15 * 60_000);
  const rl2 = rateLimit(`login:${email}`, 10, 15 * 60_000);
  if (!rl1.ok || !rl2.ok)
    return { error: "Demasiados intentos de inicio de sesión. Espera unos minutos e inténtalo de nuevo." };

  const db = await getDb();
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  // Always run a hash comparison to keep timing similar whether or not the user exists.
  const ok = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAA");
  if (!user || !ok) return { error: "Email o contraseña incorrectos." };

  await createSession(user.id);
  redirect(user.onboarded ? safeNext(next) : "/bienvenida");
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

const onboardingSchema = z.object({
  level: z.string().refine(isLevel, "Elige tu nivel."),
  grade: z.string().trim().max(40).default(""),
  subjects: z.array(z.string().refine(isSubject)).min(1, "Elige al menos una asignatura.").max(12),
  goals: z.array(z.string().max(40)).max(6).default([]),
  dailyGoalMinutes: z.coerce.number().int().min(5).max(240).default(20),
  explanationStyle: z.enum(["equilibrado", "visual", "ejemplos", "pasos"]).default("equilibrado"),
});

export async function completeOnboardingAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser({ onboarded: false });
  const parsed = onboardingSchema.safeParse({
    level: formData.get("level"),
    grade: formData.get("grade") ?? "",
    subjects: formData.getAll("subjects"),
    goals: formData.getAll("goals"),
    dailyGoalMinutes: formData.get("dailyGoalMinutes") ?? 20,
    explanationStyle: formData.get("explanationStyle") ?? "equilibrado",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Revisa los datos." };
  const d = parsed.data;
  const db = await getDb();
  await db
    .update(schema.users)
    .set({
      level: d.level,
      grade: d.grade,
      subjects: d.subjects,
      goals: d.goals,
      dailyGoalMinutes: d.dailyGoalMinutes,
      onboarded: true,
      prefs: sql`${schema.users.prefs} || ${JSON.stringify({ explanationStyle: d.explanationStyle })}::jsonb`,
    })
    .where(eq(schema.users.id, user.id));
  redirect("/inicio");
}
