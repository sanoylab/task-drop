import { defineConfig } from "drizzle-kit";

// The CLI runs outside Next.js, which loads .env.local itself, so load it
// here via Node's built-in loader — no dotenv dependency needed.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Absent locally is fine; CI/prod supply DATABASE_URL directly.
}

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
