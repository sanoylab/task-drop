# TaskDrop

A lightweight feedback and task tracker a solo engineer shares directly with
non-technical clients via an unauthenticated share link (`/p/{token}`) — no
client accounts, no signup, no email threads. Full functional spec is
[`SPEC.md`](./SPEC.md).

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind v4 + shadcn/ui · TanStack
Query · Drizzle ORM + `postgres.js` · Postgres · S3-compatible object storage
(MinIO/R2/Supabase Storage/B2) · Zod · `jose` (signed session cookies) ·
Vitest + Playwright. See `CLAUDE.md` for the full list and the hard
constraints (4.5 MB request body cap, short function timeouts, no
in-process state, single `DATABASE_URL`) this app is built around.

## Local development (zero cloud accounts)

Everything runs offline. `docker-compose.yml` starts a local Postgres and a
local MinIO (S3-compatible object storage) with a bucket already created.

```bash
cp .env.example .env.local
# fill in OWNER_PASSWORD_HASH and SESSION_SECRET — see "Environment
# variables" below. Everything else in .env.example already matches the
# docker-compose services and needs no changes for local dev.

docker compose up -d --wait postgres minio
docker compose up -d minio-init   # one-shot; exits 0, that's expected

npm install
npm run db:migrate
npm run dev
```

Open http://localhost:3000. Log in as the owner at `/login` with
`OWNER_EMAIL` and the plaintext password you hashed into
`OWNER_PASSWORD_HASH`. Optionally run `npm run seed` for a demo project with
sample work items.

`npm run verify` (typecheck, lint, build, Vitest, Playwright) is what a
change is actually judged against — it also brings up `postgres`/`minio` and
runs migrations itself, so it works from a clean checkout with nothing
running yet.

## Environment variables

Every variable is documented with inline comments in
[`.env.example`](./.env.example) — copy it to `.env.local` for local dev, or
set the same names as Vercel project environment variables in production.
Summary:

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | **The only** database configuration input. Never split into `PGHOST`/`PGUSER`/etc — see "Database" below. |
| `OWNER_EMAIL` | yes | Single admin login. No signup flow, no user table. |
| `OWNER_PASSWORD_HASH` | yes | bcrypt hash, never the plaintext password. Escape every `$` as `\$` in `.env.local` (Next's env loader treats unescaped `$word` as a variable reference and silently corrupts the hash). |
| `SESSION_SECRET` | yes | Signs the `jose` JWT session cookies (owner and client). Generate with `openssl rand -base64 32`. |
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_FORCE_PATH_STYLE` | yes | Object storage, S3-compatible. Defaults in `.env.example` point at the local MinIO. |
| `NEXT_PUBLIC_S3_ENDPOINT` | yes | Must match `S3_ENDPOINT`. Duplicated under `NEXT_PUBLIC_` so `middleware.ts`'s CSP can allow the browser's direct upload PUT against a presigned URL. Not a secret — the browser already sees this origin in every presigned URL. |
| `TRANSCRIPTION_PROVIDER` | no | `none` (default) runs a no-op provider — voice memos upload and play fine, just without a transcript. See "Adding a real transcription provider" below. |
| `CRON_SECRET` | no | Authorizes the daily upload-cleanup and notification-flush cron routes (`vercel.json`). Vercel sends this automatically as a Bearer token on cron-triggered requests once set as a project env var. Leave unset locally; trigger those routes manually with a matching header if you need to test them. |
| `NTFY_TOPIC` | no | Unset uses a no-op `Notifier`. Set to a topic name to get a push notification (via [ntfy.sh](https://ntfy.sh)) on new client items/comments. |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Both unset uses a console `EmailSender` (logs instead of sending). Set both to send real emails via [Resend](https://resend.com) on status changes to "ready to test"/"done". |

## Database

All application tables live in the `task_drop` Postgres schema, never
`public` — this is enforced by `drizzle.config.ts`'s `schemaFilter` and by
the first migration running `CREATE SCHEMA IF NOT EXISTS task_drop;` before
anything else. `DATABASE_URL` is the only configuration input; the app
never reads `PGHOST`/`PGUSER`/`PGPASSWORD`/etc, and never assembles a
connection string from parts.

**Running migrations against a remote database.** Point `DATABASE_URL` (in
`.env.local`, or your shell environment for a one-off run) at the remote
connection string, then run:

```bash
npm run db:migrate
```

This is the same command used locally — nothing about it is
environment-specific. `npm run db:generate` creates a new migration file
from a schema change under `db/schema/`; commit the generated SQL under
`db/migrations/` along with the schema change itself.

If your provider offers a pooled connection string (e.g. via PgBouncer),
prefer it in production — this app's serverless functions each open their
own connection (`postgres.js` configured with `max: 1`, an idle timeout,
and `prepare: false`, as a module-level singleton so it survives warm
invocations), and a small unpooled instance can run out of connections
under concurrent load.

## Swapping providers

Everything provider-specific is isolated behind two directories, driven
entirely by environment variables — no other application code imports a
provider SDK (`@aws-sdk/*`, `postgres`, etc.) directly.

- **Database** (`lib/db/client.ts`): any Postgres-speaking provider works by
  changing `DATABASE_URL` alone — Neon, Supabase, RDS, a self-hosted
  instance. No code changes.
- **Object storage** (`lib/storage/`): any S3-compatible provider works by
  changing the `S3_*` variables alone — Cloudflare R2, Supabase Storage,
  Backblaze B2, AWS S3 itself, or the local MinIO this repo defaults to.
  Most non-AWS providers need `S3_FORCE_PATH_STYLE=true`; AWS S3 itself does
  not.

**Adding a real transcription provider.** `lib/transcribe/provider.ts`
defines the `TranscriptionProvider` interface; `lib/transcribe/index.ts`
selects an implementation by `TRANSCRIPTION_PROVIDER`. To add one (Whisper,
Deepgram, etc.), add a new file alongside `noop.ts` implementing the
interface, add a case for it in `getTranscriptionProvider()`, and add its
API key to `.env.example`/your environment.

## Deployment (Vercel)

1. Set every required environment variable from the table above as a
   Vercel project environment variable (Production and Preview).
2. Run `npm run db:migrate` against the production database before or as
   part of your first deploy — migrations are not run automatically on
   deploy.
3. `vercel.json` already declares the two cron routes this app needs
   (`/api/uploads/cleanup` daily, `/api/notify/flush` every 5 minutes) —
   Vercel picks these up automatically. Note: the Hobby plan only runs cron
   jobs once per day, which silently turns the notification coalescing
   window from "a few minutes" into "once a day" — a Pro plan (or an
   external scheduler hitting the same `CRON_SECRET`-gated endpoint) is
   needed for that window to behave as designed.
4. Deploy. `next build` (this repo uses `--turbopack`) and `next start` are
   Vercel's defaults for a Next.js App Router project — no custom build
   command needed.

## Testing

```bash
npm run verify   # typecheck && lint && build && test && test:e2e
```

This is the bar every change in this repo is held to — see `CLAUDE.md`.
Vitest covers validation, status transitions, access scoping, and most
business logic against a real local Postgres (not mocks). Playwright covers
two critical end-to-end paths: anonymous submission with a pasted
attachment, and access-link revocation.
