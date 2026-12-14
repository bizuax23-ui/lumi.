// Applies the SQL migrations in ./drizzle to the database in DATABASE_URL (Supabase / Postgres).
// Usage: DATABASE_URL=postgres://… npm run db:migrate
// (In development without DATABASE_URL, the embedded PGlite database migrates itself on start.)
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("Falta DATABASE_URL.");
  process.exit(1);
}
// Migrations need a session (not the transaction pooler): prefer DIRECT_DATABASE_URL when provided.
const client = postgres(process.env.DIRECT_DATABASE_URL || url, { max: 1, prepare: false });
try {
  await migrate(drizzle(client), { migrationsFolder: "drizzle" });
  console.log("✓ Migraciones aplicadas");
} catch (e) {
  console.error("✗ Error aplicando migraciones:", e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
