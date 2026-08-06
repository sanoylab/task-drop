# CLAUDE.md — TaskDrop

Operating manual for any Claude Code session working in this repo. Read this,
`PLAN.md`, and `PROGRESS.md` before doing anything else. This is an unattended,
overnight, multi-session build — assume you remember nothing from any prior
session and that all state lives on disk. Follow `.claude/AUTONOMY.md` for the
work loop itself; this file is the durable reference for stack, constraints,
and conventions.

## What this is

TaskDrop: a lightweight feedback/task tracker a solo engineer shares directly
with non-technical clients via an unauthenticated share link. Full functional
spec is `SPEC.md`. Simplicity is a hard requirement — if a feature is not in
the MVP list in `SPEC.md`, do not build it.

## Stack (approved — do not add anything outside this list without recording
why in `docs/decisions.md` and flagging it under `## Needs review` in
`PROGRESS.md`)

- Next.js 15, App Router, TypeScript, RSC for reads, Route Handlers for writes
- Tailwind CSS v4, shadcn/ui, lucide-react
- TanStack Query for client-side polling / optimistic updates
- Drizzle ORM + `postgres.js`, migrations via `drizzle-kit`
- Postgres via a single `DATABASE_URL` env var — nothing provider-specific in
  application code
- S3-compatible presigned uploads via `@aws-sdk/client-s3` and
  `@aws-sdk/s3-request-presigner` (works against R2, Supabase Storage, B2,
  local MinIO)
- Zod for all input validation, shared client/server
- `jose` for signed session cookies. No NextAuth, Clerk, or auth SaaS
- Vitest (unit), Playwright (2 critical e2e paths only)
- Deployment target: Vercel

Explicitly banned unless the owner says otherwise: Redis, a queue, tRPC,
Prisma, Zustand, Redux, any component library other than shadcn/ui.

## Hosting constraints — design around these from the start

1. **4.5 MB request body cap.** All file/image/audio bytes go browser → object
   storage directly via a presigned URL. No file bytes ever pass through a
   Route Handler or Server Action.
2. **Short function timeouts.** Nothing long-running in a request.
   Transcription is triggered by a separate call after upload completes and
   tracked via a status column — never awaited inline.
3. **No in-process state.** Every invocation is cold and isolated. Rate
   limits, counters, locks live in Postgres (`rateLimits` table), not memory.
4. **Connection limits.** `postgres.js` client is a module-level singleton
   configured with `max: 1`, an `idle_timeout`, and `prepare: false`. Prefer a
   pooled connection string if available (document in README).
5. **Portability.** Everything provider-specific lives in `lib/db/client.ts`
   and `lib/storage/`, driven entirely by env vars. No provider SDK import
   anywhere else.
6. **Zero-cloud-account local dev.** `docker-compose.yml` (Postgres + MinIO) +
   `.env.example`. `npm run dev` must work fully offline.

## Database — owner directive, non-negotiable

- The only DB configuration input is `DATABASE_URL`. Never read `PGUSER`,
  `PGPASSWORD`, `PGHOST`, `PGPORT`, `PGDATABASE`, or assemble a connection
  string from parts. `.env.example` documents `DATABASE_URL` only.
- All application tables live in a dedicated Postgres schema named
  `task_drop`, never `public`.
  - Declared once via Drizzle's `pgSchema('task_drop')`; every table is
    defined on it.
  - The first migration runs `CREATE SCHEMA IF NOT EXISTS task_drop;` before
    any `CREATE TABLE`.
  - `drizzle.config.ts` sets `schemaFilter: ['task_drop']` so drizzle-kit
    never touches `public`.
  - If tables ever land in `public` by mistake, move them with
    `ALTER TABLE ... SET SCHEMA task_drop`, never drop-and-recreate.
- Local dev DB config lives in `.env.local` (gitignored), pointed at the
  Docker Postgres container. Never point a session at a remote/production
  database during unattended runs.

## Data model

Source of truth is `SPEC.md`'s "Data model" section. Every table: `uuid`
primary keys via `gen_random_uuid()`, `timestamptz` everywhere, soft delete
(`deletedAt`) — no hard deletes anywhere in the app.

## Access model

Two roles only: owner (single admin, env-var credentials, bcrypt/argon2 +
`jose` JWT cookie, no signup/reset UI, no user table) and client (no account,
scoped httpOnly cookie per project share link `/p/{token}`). All access
scoping goes through one helper, `requireProjectAccess()` in `lib/auth/`
— every client-facing Route Handler and Server Component calls it first.
Never scatter access checks through query code.

## Directory layout

```
app/(owner)/       owner-authenticated pages (board, project admin)
app/(client)/      anonymous/share-link pages (/p/[token], item detail)
app/api/           Route Handlers — thin: Zod parse -> lib/ function -> response
lib/               business logic, auth, storage, db client, providers
  auth/            requireProjectAccess, session helpers
  db/              client.ts (singleton), query helpers
  storage/         presign/complete, provider-agnostic
  notify/          Notifier interface + implementations
  email/           EmailSender interface + implementations
  transcribe/      TranscriptionProvider interface + implementations
db/
  schema/          Drizzle schema files, one per table group
  migrations/       drizzle-kit generated SQL
components/ui/     shadcn primitives (generated, don't hand-edit style)
components/        app components
docs/decisions.md  append-only log of non-obvious choices
```

## Engineering conventions

- Route Handlers stay thin: Zod parse, call a `lib/` function, map to
  response. No Drizzle queries inline in a route file.
- All errors return a consistent JSON shape. Never leak stack traces or SQL.
- Structured logging with a request correlation id.
- Rate-limit every anonymous endpoint, per access link and per IP, via the
  `rateLimits` table.
- Sanitize all rendered markdown. Treat client-submitted content as hostile.
- Security headers + strict CSP set in `next.config.ts`.
- No secrets in source. `.env.local` locally, Vercel env vars in prod,
  `.env.example` always kept complete and checked in.
- The word "ticket" never appears in client-facing UI — use "request".

## Testing & verification

`npm run verify` = `typecheck && lint && build && test && test:e2e` and must
stay green. A task is not done because the code looks right — it's done when
`npm run verify` passes. Write tests in the same commit as the code.
Vitest: validation, status transitions, `shortRef` generation, access
scoping. Playwright: anonymous submit with attachment; access-link revocation
returns 404. Do not chase coverage.

## Working loop for this repo

See `.claude/AUTONOMY.md` for the full unattended loop (state files, retry
policy, finishing criteria). Short version: read `PLAN.md` +
`PROGRESS.md` → pick next task → implement + test → `npm run verify` → commit
→ update `PROGRESS.md` → repeat. Append every non-obvious decision to
`docs/decisions.md` as you make it, not retroactively.
