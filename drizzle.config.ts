import { defineConfig } from "drizzle-kit";

// `npm run db:generate` creates SQL migrations from src/server/db/schema.ts.
// `npm run db:migrate` applies them to DATABASE_URL (Supabase / Postgres).
// In development without DATABASE_URL, the app applies them to PGlite automatically.
export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://localhost:5432/lumi" },
  strict: true,
});
