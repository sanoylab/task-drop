import { loadEnvConfig } from "@next/env";

// Vitest doesn't load .env.local the way Next.js does; load it here so
// tests that touch lib/db/client.ts (or anything else reading env vars) see
// the same local config `npm run dev` / `docker compose` use. Uses @next/env
// (the same loader Next itself uses, not Node's built-in
// process.loadEnvFile — see docs/decisions.md for why that matters for
// secrets containing `$`, like a bcrypt hash).
//
// @next/env deliberately skips .env.local when NODE_ENV is "test" (so CI
// runs are reproducible regardless of a developer's local overrides) — but
// Vitest sets NODE_ENV=test, and this project has no separate .env.test
// with its own copy of every secret. Load with NODE_ENV temporarily unset
// so .env.local is included, then restore it. Next's types declare
// NODE_ENV readonly, so this needs a mutable view of process.env.
const mutableEnv = process.env as Record<string, string | undefined>;
const originalNodeEnv = mutableEnv.NODE_ENV;
delete mutableEnv.NODE_ENV;
loadEnvConfig(process.cwd());
mutableEnv.NODE_ENV = originalNodeEnv;
