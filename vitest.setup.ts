// Vitest doesn't load .env.local the way Next.js does; load it here so
// tests that touch lib/db/client.ts (or anything else reading DATABASE_URL)
// see the same local config `npm run dev` / `docker compose` use.
try {
  process.loadEnvFile(".env.local");
} catch {
  // Absent locally is fine; CI/prod supply env vars directly.
}
