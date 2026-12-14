import "server-only";
import fs from "node:fs";
import path from "node:path";
import { drizzle as drizzlePg, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import * as schema from "./schema";
import { env } from "@/server/env";

export type DB = PostgresJsDatabase<typeof schema>;

type DbState = { promise: Promise<DB> | null };
const g = globalThis as unknown as { __lumiDb?: DbState };
const state: DbState = g.__lumiDb ?? (g.__lumiDb = { promise: null });

const MIGRATIONS_DIR = path.join(process.cwd(), "drizzle");

/** Keeps only `sslmode` from the query string (integrations may add params Postgres doesn't accept). */
export function cleanDbUrl(raw: string) {
  try {
    const u = new URL(raw);
    const ssl = u.searchParams.get("sslmode");
    u.search = ssl ? `?sslmode=${ssl}` : "";
    return u.toString();
  } catch {
    return raw;
  }
}

async function createPostgres(): Promise<DB> {
  const { default: postgres } = await import("postgres");
  // `prepare: false` keeps us compatible with Supabase's transaction pooler (pgbouncer).
  const url = cleanDbUrl(env.databaseUrl);
  const client = postgres(url, {
    prepare: false,
    // Supabase requires TLS; its pooler certificate isn't in Node's default CA list.
    ssl: /supabase\.(co|com)/.test(url) && !url.includes("sslmode=") ? "require" : undefined,
    max: env.isProd ? 5 : 10,
    idle_timeout: 20,
  });
  const db = drizzlePg(client, { schema });
  // Creates/updates the tables on first use, so a fresh Supabase works without manual steps.
  try {
    const { migrate } = await import("drizzle-orm/postgres-js/migrator");
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  } catch (e) {
    console.error("[db] migration failed", (e as Error).message);
  }
  return db;
}

async function createPglite(): Promise<DB> {
  const { PGlite } = await import("@electric-sql/pglite");
  const { drizzle } = await import("drizzle-orm/pglite");
  const { migrate } = await import("drizzle-orm/pglite/migrator");
  fs.mkdirSync(env.pgliteDir, { recursive: true });
  const client = new PGlite(env.pgliteDir);
  const db = drizzle(client, { schema });
  // Development convenience: apply pending migrations automatically.
  await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  // The query builder API is identical across drivers; expose a single DB type.
  return db as unknown as DB;
}

/** Lazily connect. Never runs at build time because every caller is behind a request. */
export function getDb(): Promise<DB> {
  if (!env.databaseUrl && process.env.VERCEL)
    // Serverless filesystems are ephemeral: an embedded database would silently lose every write.
    throw new Error("DATABASE_URL es obligatoria en Vercel (usa la cadena de conexión de Supabase).");
  if (!state.promise) {
    state.promise = (env.databaseUrl ? createPostgres() : createPglite()).catch((err) => {
      state.promise = null;
      throw err;
    });
  }
  return state.promise;
}

export { schema };
