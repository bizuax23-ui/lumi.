// Applies the SQL migrations in ./drizzle to the database in DATABASE_URL (Supabase / Postgres).
// Usage: DATABASE_URL=postgres://… npm run db:migrate  (also runs automatically before `npm run build`)
// (In development without DATABASE_URL, the embedded PGlite database migrates itself on start.)
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const pick = (...names) => names.map((n) => process.env[n]).find((v) => v && v.trim());
const url = pick("DIRECT_DATABASE_URL", "DATABASE_URL", "POSTGRES_URL");
if (!url) {
  // Local builds use the embedded database, which migrates itself on start.
  console.log("Sin base de datos externa: se omiten las migraciones.");
  process.exit(0);
}
const clean = (raw) => {
  try {
    const u = new URL(raw);
    const ssl = u.searchParams.get("sslmode");
    u.search = ssl ? `?sslmode=${ssl}` : "";
    return u.toString();
  } catch {
    return raw;
  }
};
// Migrations need a session (not the transaction pooler): prefer DIRECT_DATABASE_URL when provided.
const c = clean(url);
const client = postgres(c, { max: 1, prepare: false, ssl: /supabase\.(co|com)/.test(c) && !c.includes("sslmode=") ? "require" : undefined });
try {
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log("✓ Migraciones aplicadas");
} catch (e) {
  console.error("✗ Error aplicando migraciones:", e.message);
  // Do not block the deploy: the app retries the migration on first use.
} finally {
  await client.end();
}
