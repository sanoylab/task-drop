import { defineConfig } from "drizzle-kit";
import { loadEnvConfig } from "@next/env";

// The CLI runs outside Next.js, so load .env.local the same way Next itself
// does — @next/env, not Node's built-in process.loadEnvFile. The two treat
// `\$` escaping differently, and secrets like a bcrypt hash are full of `$`;
// see docs/decisions.md.
loadEnvConfig(process.cwd());

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set (expected in .env.local or the environment)");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema/index.ts",
  out: "./db/migrations",
  // drizzle-kit must never manage or drop anything in `public`.
  schemaFilter: ["task_drop"],
  dbCredentials: {
    url: process.env.DATABASE_URL,
  },
});
