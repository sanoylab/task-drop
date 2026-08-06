# PROGRESS.md — TaskDrop

Status values: `todo`, `doing`, `done`, `blocked`. Update this file after
every single task, before starting the next one. See `.claude/AUTONOMY.md`
for the loop this file supports.

## Needs review

(nothing yet)

## Phase 1

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P1.1 | done   | cc2bef6 | Node/npm were missing from the box; installed via `brew install node@22` (prior session). Scaffolded via `create-next-app@15` (pinned major per approved stack — latest defaults to Next 16) into a temp dir and merged in, since create-next-app refuses to run in a non-empty directory. Directory layout from CLAUDE.md created. `npm run lint` and `npm run build` (turbopack) both pass. |
| P1.2 | done   | PENDING | shadcn/ui init (`base-nova` preset -> `@base-ui/react`, see decisions log), `lucide-react`, `next-themes` wired via `components/theme-provider.tsx` + `components/theme-toggle.tsx`, `class="dark"` strategy, system default. Single indigo accent hue set in `app/globals.css` on top of shadcn's neutral scale. Verified light/dark render via `npm run dev` + curl smoke test. |
| P1.3 | done   | PENDING | TS strict mode was already on from the scaffold. Added `typecheck` (`tsc --noEmit`) and `test` (`vitest run`) scripts, `vitest.config.mts` (node environment), one smoke test on shadcn's `cn()` helper in `lib/utils.test.ts`. Moved the `shadcn` CLI package to devDependencies (it landed in `dependencies` from `shadcn init`, but it's build-time only). |
| P1.4 | done   | PENDING | `docker-compose.yml`: `postgres:16-alpine` (named volume, healthcheck) + `minio/minio` (named volume, healthcheck) + one-shot `minio/mc` init that creates the `task-drop` bucket and sets it private. No pgcrypto extension needed on PG16 (see decisions log). `.env.example` covers DB, owner session, storage, transcription, notifications/email vars. `.env.local` (was `.env`) filled in to match, pointed at the compose services. Verified `docker compose up -d` -> both healthy, bucket created, `gen_random_uuid()` works. |
| P1.5 | done   | PENDING | `db/schema/*.ts` for all seven SPEC.md tables plus `work_item_search` (maintained search table, not a generated column — see decisions log), all on `pgSchema('task_drop')`. `drizzle.config.ts` with `schemaFilter: ['task_drop']`, loads `.env.local` via Node's built-in `process.loadEnvFile` (no dotenv dependency). `projects.code`/`.itemSeq` and `activityEvents.deletedAt` added beyond SPEC.md's literal column lists; `rateLimits` and `projectAccessLinks` deliberately kept without extra soft-delete columns — all reasoned in decisions log. typecheck/lint pass. |
| P1.6 | done   | PENDING | `db/migrations/0000_*.sql` (drizzle-kit generate, hand-edited to `CREATE SCHEMA IF NOT EXISTS`) + `0001_work_item_search_trigger.sql` (hand-written: `refresh_work_item_search()` function, 3 triggers on work_items/comments/attachments, GIN index). `npm run db:migrate` added. Verified against Docker Postgres: schema/tables/triggers all created, search vector updates live on insert/comment, `to_tsquery` match works, re-running migrate is a no-op. |
| P1.7 | done   | PENDING | `lib/db/client.ts`: `postgres.js` module-level singleton, `max: 1`, `idle_timeout: 20`, `prepare: false`, reads only `DATABASE_URL`, wrapped in `drizzle()` with the schema attached. Exercised indirectly by the P1.9 health check route. |
| P1.8 | done   | PENDING | `db/seed.ts` (run via `npm run seed` / `tsx`, added as an explicit devDependency — see decisions log): one "DEMO" project, 6 work items spanning every status and type, an activity event per item plus one comment + status-change event on the `needs_info` item. Idempotent: checks for an existing project by `code` and skips with a log line if found. Verified against Docker Postgres: first run inserts all 6, second run no-ops. |
| P1.9 | done   | PENDING | `lib/health.ts` (`checkHealth()`, `select 1` via the P1.7 client) + thin `GET /api/health` route (200 when ok, 503 otherwise). Added `vitest.setup.ts` (loads `.env.local` for test workers, which don't inherit Next's own env loading) wired via `vitest.config.mts`'s `setupFiles`. Verified with a Vitest test against the real Docker Postgres and a curl smoke test through `npm run dev`. |
| P1.10 | done  | PENDING | `@playwright/test` installed, `npx playwright install chromium --with-deps` run. `playwright.config.ts` boots via `npm run start` against the already-built `.next` (reuses the `build` step `npm run verify` runs first, rather than rebuilding under Turbopack dev). `e2e/health.spec.ts` placeholder hits `/api/health`. `npm run test:e2e` passes. |
| P1.11 | done  | PENDING | `npm run verify` wired, extended beyond PLAN.md's literal script to bootstrap its own infra first (`docker compose up -d --wait postgres minio && docker compose up -d minio-init && npm run db:migrate`) so it's self-sufficient across the unattended build's memory-less sessions — reasoned in decisions log, including a `--wait`-exits-1-on-a-one-shot-container gotcha and its fix. Verified green end to end from a fully stopped Docker state. |
| P1.12 | done  | PENDING | `next.config.ts`: CSP skeleton (default-src 'self', no unsafe-inline/eval needed — Next's App Router hydration works fine under it) + X-Content-Type-Options, X-Frame-Options, Referrer-Policy, Permissions-Policy (camera/microphone allowed same-origin for P3.6/P4 capture, not blocked), HSTS, `poweredByHeader: false`. Verified headers present via curl against `npm run start` and that the page still renders. Phase 1 complete: `npm run verify` green end to end. |

## Phase 2

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P2.1 | done   | PENDING | `lib/auth/credentials.ts` (Zod env schema for `OWNER_EMAIL`/`OWNER_PASSWORD_HASH`, `verifyOwnerCredentials()`) + `lib/auth/session.ts` (`jose` HS256 JWT issue/verify, 7d TTL). Used `bcryptjs` (pure JS, no native build) instead of `bcrypt`/`argon2` — see decisions log. Vitest covers session round-trip/tamper/garbage-token cases and credential accept/reject/case-insensitivity, all self-contained (stub their own env, no dependency on `.env.local`'s actual values). |
| P2.2 | done   | PENDING | `POST /api/auth/login` + `POST /api/auth/logout` Route Handlers, minimal `app/(owner)/login` page (shadcn Input/Label/Button). `lib/api/errors.ts` shared error-JSON helper. Hit and fixed a real bug along the way: bcrypt hashes need `\$`-escaping in `.env*` files or Next's env loader mangles them via variable expansion; standardized all scripts on `@next/env` instead of mixing it with Node's `process.loadEnvFile` — full writeup in decisions log. Verified end to end via curl against a real `next start`: wrong password 401, correct password 200 + cookie, logout clears it. |
| P2.3 | done   | PENDING | `getOwnerSession()` (single cookie read point) added to `lib/auth/session.ts`. `app/(owner)/layout.tsx` redirects to `/login` when there's no session. Moved `/login` out of the `(owner)` group to avoid a self-redirect loop — reasoned in decisions log. Verified both directions against a real `next start` with a temporary scratch page (removed before commit): no cookie -> 307, valid cookie -> 200. No owner-scoped API routes exist yet to exercise the 401 JSON path; `getOwnerSession()` is ready for P2.4's routes to use. |
| P2.4 | done   | PENDING | `lib/projects/`: `schemas.ts` (Zod), `code.ts` (`generateUniqueProjectCode`, collision-safe via a DB lookup loop), `service.ts` (list/get/create/update, update also handles the archive toggle). `GET`/`POST /api/projects`, `PATCH /api/projects/[id]`, all owner-gated (401 via `getOwnerSession()`). Minimal `app/(owner)/projects` list + create form (RSC list, client create form). Login now redirects to `/projects`. Verified end to end via curl: 401 unauth, create, list (API + rendered UI), archive toggle. |
| P2.5 | done   | PENDING | `lib/workItems/shortRef.ts`: `generateShortRef(tx, projectId)` does an atomic `UPDATE projects SET item_seq = item_seq + 1 ... RETURNING` (the row lock serializes concurrent callers at the DB level) and formats `CODE-N`. Must run inside the same transaction as the work item insert. Vitest: sequential values, 20-way concurrent `Promise.all` all unique, throws for a nonexistent project. |
| P2.6 | done   | PENDING | `lib/workItems/`: `schemas.ts` (Zod enums mirroring the pg enums, create/update input schemas — update deliberately excludes `status`, reserved for P2.7's transition function), `service.ts` (create wraps `generateShortRef` in a transaction; list/get/update). Vitest covers create+shortRef, get/list round-trip, field update leaving status untouched, nonexistent-id lookup. Also added Route Handlers now (not explicit in PLAN.md's P2.6 text, but P2.10 needs them and P2.4 set that precedent for projects): `GET`/`POST /api/projects/[id]/work-items`, `GET`/`PATCH /api/work-items/[id]`, all owner-gated. Verified end to end via curl against a real `next start`. |
| P2.7 | done   | PENDING | `lib/workItems/transitions.ts`: explicit `ALLOWED_TRANSITIONS` map (permissive any-to-any except self-transitions, matching the Kanban drag-and-drop/1-6-shortcut UX from P5.2/P5.5 — reasoned in decisions log), `transitionWorkItemStatus()` in a transaction: validates, updates status (+ sets/clears `closedAt`), writes an `activityEvents` row. `POST /api/work-items/[id]/status`, owner-gated, 400 on an invalid transition. Vitest covers the map's shape, activity-event content, `closedAt` set/clear, self-transition rejection, nonexistent-id. Verified end to end via curl. |
| P2.8 | done   | PENDING | `lib/auth/access.ts`: `requireProjectAccess(projectId)` — owner branch fully implemented (bypasses via `getOwnerSession()`), client-cookie branch stubbed (returns `null`) pending Phase 4's access links. Signature takes `projectId` not `request` — reasoned in decisions log. Vitest mocks `next/headers` (required since `cookies()` throws outside a live request context) covering valid-owner/no-cookie/garbage-cookie cases. |
| P2.9 | done   | PENDING | `lib/workItems/activity.ts`: `listActivityEvents()` (chronological, non-deleted) + `describeActivityEvent()` (pure, human-readable formatting — reused by the render, Vitest-covered directly). Minimal `app/(owner)/work-items/[id]` detail page renders title/status/timeline via `ActivityTimeline`. Verified against a real seeded item (`DEMO-3`) via curl: both its activity events (creation, status change to `needs_info`) render correctly. |
| P2.10 | done  | PENDING | Route Handler tests calling exported `GET`/`POST`/`PATCH` functions directly with constructed `Request`s and mocked `params` promises, not a running server — covers project CRUD (`/api/projects`, `/api/projects/[id]`), work item CRUD (`/api/projects/[id]/work-items`, `/api/work-items/[id]`), and status transitions (`/api/work-items/[id]/status`). `next/headers` mocked per file via shared `lib/test-support/cookie-store.ts`. Phase 2 complete: `npm run verify` green end to end (63 Vitest tests, 1 Playwright test). |

## Phase 3

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P3.1 | done   | PENDING | `lib/storage/`: `client.ts` (S3Client singleton, env-var only: `S3_ENDPOINT`/`S3_REGION`/`S3_FORCE_PATH_STYLE`/`S3_ACCESS_KEY_ID`/`S3_SECRET_ACCESS_KEY`/`S3_BUCKET`), `presign.ts` (`generateStorageKey` — random, never from filename; `getPresignedUploadUrl`/`getPresignedDownloadUrl`, 5 min TTL). No `@aws-sdk/client-s3` import outside this directory. Vitest does a real presigned PUT+GET round trip against the local MinIO (not mocked) plus a rejected-GET-on-unknown-key case. |
| P3.2 | done   | e6e8bde | `db/schema/attachments.ts`: `workItemId` now nullable, `projectId` added (`notNull`, FK to `projects`) — a client pastes a screenshot before the work item exists, so the row must be scopeable/findable before it's linked; migration `0002_attachments_nullable_work_item.sql` — reasoned in decisions log (this schema change was left uncommitted by a prior session; finished it as part of this task, including the decisions-log entry it was missing). `lib/uploads/`: `limits.ts` (25 MB cap, `classifyAttachmentKind`, executable-content-type denylist), `schemas.ts`, `service.ts` (`createPendingUpload` — inserts the pending row, gets a presigned PUT URL). `POST /api/uploads/presign`, gated by `requireProjectAccess` (404, not 401 — first route to actually exercise P2.8's dual owner/client contract) rather than `getOwnerSession` directly, since both roles use it. Vitest covers kind classification, executable rejection, and the route's 400/404/201 paths against real Postgres + MinIO. |
| P3.3 | done   | 31e0f4f | `lib/uploads/service.ts`: `completeUpload()` (flips `uploadStatus=complete`, records width/height/durationSeconds if given), `getAttachment()`, `cleanupStalePendingUploads()`. `POST /api/uploads/complete`, gated the same way as P3.2 (looks up the attachment first for its `projectId`, then `requireProjectAccess`). `GET /api/uploads/cleanup` — soft-deletes (not a hard DELETE — see decisions log) attachments stuck `pending` >24h, gated by `CRON_SECRET` bearer token (Vercel's convention for cron routes), wired via new `vercel.json` (`crons`, daily 03:00). `.env.example`/`.env.local` gained `CRON_SECRET` (unset locally). Vitest covers complete's 400/404/200 paths and cleanup's auth gate + stale-vs-fresh soft-delete boundary against real Postgres. |
| P3.4 | done   | 7ae9c3e | `GET /api/attachments/[id]/download`: looks up the attachment, `requireProjectAccess`, 307-redirects to a fresh `getPresignedDownloadUrl()` per request (nothing cached — see decisions log). Vitest directly exercises "bucket stays private end to end": fetches the redirect target and confirms real bytes come back, then strips the presigned query params and confirms the bare object URL is rejected (403), plus 404s for a missing attachment / no access. |
| P3.5 | done   | 1071682 | No submit form/comment box exist yet for this to plug into (P4.5/P4.6/P6.1), so built standalone: `lib/uploads/client.ts` (pure presign→XHR-PUT-with-progress→measure-dimensions→complete orchestrator, Vitest-covered with a mocked `fetch` + injected fake `XMLHttpRequest`) + `components/attachments/paste-capture-zone.tsx` (paste/drag-drop/file-input/camera-input UI, images only per SPEC.md, `onAttached`/`onRemoved` callbacks for a future form to track ids). No jsdom/RTL in this repo, so the component itself was verified by actually driving it with Playwright against a temporary scratch route (removed before commit) — real paste event, real file input, real upload to MinIO, thumbnail/progress-ring/done-check/remove all confirmed in a real browser. That verification pass surfaced two pre-existing, unrelated CSP bugs blocking every page's hydration and all browser→storage uploads under `next start` — fixed via `middleware.ts` (per-request nonce + `NEXT_PUBLIC_S3_ENDPOINT` in `connect-src`) since both would've blocked P3.9/P4.8's e2e paths regardless; full writeup in decisions log. `npm run verify` green (97 Vitest tests, 1 Playwright test). |
| P3.6 | todo | | |
| P3.7 | todo | | |
| P3.8 | todo | | |
| P3.9 | todo | | |

## Phase 4

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P4.1 – P4.8 | todo | | not started |

## Phase 5

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P5.1 – P5.6 | todo | | not started |

## Phase 6

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P6.1 – P6.5 | todo | | not started |

## Phase 7

| Task | Status | Commit | Note |
|------|--------|--------|------|
| P7.1 – P7.2 | todo | | not started |
