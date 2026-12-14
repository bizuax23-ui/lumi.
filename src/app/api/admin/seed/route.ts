import { randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { env } from "@/server/env";
import { getDb, schema } from "@/server/db";
import { hashPassword } from "@/server/auth/password";
import { createDocument, processDocument } from "@/server/services/documents";
import { minhash } from "@/server/moderation/similarity";
import { SEED_DOCS } from "@/server/seed/content";
import { jsonError } from "@/server/http";

export const maxDuration = 300;

function authorized(req: Request) {
  if (!env.seedToken) return false;
  const given = Buffer.from((req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, ""));
  const expected = Buffer.from(env.seedToken);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Publishes Lumi's own sample notes so a fresh installation has a non-empty library.
 * Idempotent (skips titles that already exist). Disabled unless SEED_TOKEN is set.
 */
export async function POST(req: Request) {
  if (!env.seedToken) return jsonError("No encontrado.", 404);
  if (!authorized(req)) return jsonError("No autorizado.", 401);
  const db = await getDb();
  let [team] = await db.select().from(schema.users).where(eq(schema.users.username, "equipolumi")).limit(1);
  if (!team) {
    [team] = await db
      .insert(schema.users)
      .values({
        email: "equipo@lumi.invalid",
        // Random password: this account is not meant to sign in.
        passwordHash: await hashPassword(randomBytes(24).toString("base64url")),
        name: "Equipo Lumi",
        username: "equipolumi",
        bio: "Apuntes de ejemplo creados por el equipo de Lumi para que pruebes todas las herramientas.",
        avatarColor: "#6638F5",
        level: "eso",
        onboarded: true,
      })
      .returning();
  }
  const created: string[] = [];
  for (const d of SEED_DOCS) {
    const [exists] = await db
      .select({ id: schema.documents.id })
      .from(schema.documents)
      .where(and(eq(schema.documents.ownerId, team.id), eq(schema.documents.title, d.title)))
      .limit(1);
    if (exists) continue;
    const buf = Buffer.from(d.text, "utf8");
    const { id } = await createDocument(team.id, d, [{ name: "apuntes.txt", mime: "text/plain", size: buf.length }], [buf]);
    const r = await processDocument(id, team.id);
    if (r.status !== "ready") continue;
    await db
      .update(schema.documents)
      .set({ visibility: "public", publishedAt: new Date(), moderation: "ok", signature: minhash(d.text) })
      .where(eq(schema.documents.id, id));
    created.push(d.title);
  }
  return Response.json({ ok: true, created });
}
