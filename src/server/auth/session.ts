import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { io } from "next/cache";
import { eq } from "drizzle-orm";
import { getDb, schema } from "@/server/db";
import { env } from "@/server/env";
import type { User } from "@/server/db/schema";

export const SESSION_COOKIE = "lumi_session";
const SESSION_DAYS = 30;

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Creates a DB session and sets the cookie. Only callable from Server Actions / Route Handlers. */
export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  const db = await getDb();
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? "";
  await db.insert(schema.sessions).values({ id: hashToken(token), userId, expiresAt, userAgent: ua });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.isProd || env.appUrl.startsWith("https://"),
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.delete(schema.sessions).where(eq(schema.sessions.id, hashToken(token)));
  }
  store.delete(SESSION_COOKIE);
}

export type SessionUser = Pick<
  User,
  | "id"
  | "email"
  | "name"
  | "username"
  | "avatarColor"
  | "role"
  | "level"
  | "grade"
  | "subjects"
  | "goals"
  | "prefs"
  | "onboarded"
  | "xp"
  | "bio"
  | "school"
  | "dailyGoalMinutes"
  | "createdAt"
>;

async function lookup(token: string): Promise<SessionUser | null> {
  const db = await getDb();
  const rows = await db
    .select({ session: schema.sessions, user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(eq(schema.sessions.id, hashToken(token)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.session.expiresAt.getTime() < Date.now()) {
    await db.delete(schema.sessions).where(eq(schema.sessions.id, row.session.id));
    return null;
  }
  const u = row.user;
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    username: u.username,
    avatarColor: u.avatarColor,
    role: u.role,
    level: u.level,
    grade: u.grade,
    subjects: u.subjects,
    goals: u.goals,
    prefs: u.prefs,
    onboarded: u.onboarded,
    xp: u.xp,
    bio: u.bio,
    school: u.school,
    dailyGoalMinutes: u.dailyGoalMinutes,
    createdAt: u.createdAt,
  };
}

/**
 * Current user or null. Reads cookies → must run at request time (inside <Suspense>).
 * Wrapped in React `cache` so layout + page + components share one lookup per request.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  // Everything after a session read is per-request: allow clocks, randomness and DB I/O.
  await io();
  if (!token) return null;
  return lookup(token);
});

/** Current user or redirect to login. Use in pages, layouts and Server Actions. */
export async function requireUser(opts: { onboarded?: boolean } = { onboarded: true }): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/salir?next=/entrar");
  if (opts.onboarded !== false && !user.onboarded) redirect("/bienvenida");
  return user;
}

/** For Route Handlers: returns the user or null (caller returns 401). */
export async function getApiUser(): Promise<SessionUser | null> {
  return getCurrentUser();
}

export function isModerator(user: Pick<User, "role">) {
  return user.role === "moderator" || user.role === "admin";
}
