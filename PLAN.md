# PLAN.md — TaskDrop build plan

Numbered, individually verifiable tasks. Work them in order within a phase;
phases are ordered but a later phase's task can be pulled forward only if
nothing in it depends on an undone earlier task. Update `PROGRESS.md`, not
this file, as work happens — this file only changes if the plan itself turns
out to be wrong (record why in `docs/decisions.md` if so).

## Phase 1 — scaffold, schema, local infra

- P1.1 Init Next.js 15 (App Router, TS, ESLint) project at repo root with the
  `app/(owner)/`, `app/(client)/`, `app/api/`, `lib/`, `db/schema/`,
  `components/ui/`, `components/` layout. `package.json` scripts stubbed:
  `dev`, `build`, `start`, `lint`.
- P1.2 Tailwind CSS v4 + shadcn/ui init + lucide-react. Base theme tokens
  (neutral gray + one accent), light/dark via system preference + manual
  toggle wiring (`next-themes` is part of the shadcn baseline, not a new dep
  to ask about — confirm in decisions log).
- P1.3 TypeScript strict mode, `npm run typecheck` script. Vitest installed
  and configured (`npm run test`). One smoke test passing.
- P1.4 `docker-compose.yml`: Postgres (with a startup script/extension setup
  for `gen_random_uuid()` / pgcrypto) + MinIO, both with named volumes and
  healthchecks. `.env.example` complete for all vars needed through Phase 3.
  `.env.local` created locally (gitignored) pointed at the compose services.
- P1.5 Drizzle: `db/schema/*.ts` for all seven tables from `SPEC.md`, declared
  on `pgSchema('task_drop')`. `drizzle.config.ts` with
  `schemaFilter: ['task_drop']`.
- P1.6 First migration: `CREATE SCHEMA IF NOT EXISTS task_drop;` then all
  `CREATE TABLE`s, the generated `tsvector` search column + trigger/maintained
  search table for `workItems`. `npm run db:migrate` script. Migration runs
  clean against the Docker Postgres from empty.
- P1.7 `lib/db/client.ts`: module-level singleton `postgres.js` client,
  `max: 1`, `idle_timeout`, `prepare: false`, reads only `DATABASE_URL`.
- P1.8 Seed script (`npm run seed`): one sample project, a handful of work
  items across statuses/types, idempotent or clearly destructive-and-labeled.
- P1.9 `GET /api/health` route: checks DB connectivity, returns JSON status.
  Thin Route Handler per convention.
- P1.10 Playwright installed (`npx playwright install chromium`), config
  present, `npm run test:e2e` runs (even if the only spec is a placeholder
  that hits `/api/health`).
- P1.11 Wire `npm run verify` = `typecheck && lint && build && test &&
  test:e2e` in `package.json`. Get it green on the scaffold as it stands.
- P1.12 `next.config.ts`: baseline security headers + CSP skeleton (tightened
  further once real external origins — S3/MinIO, ntfy, Resend — are known).

## Phase 2 — owner auth, project CRUD, work item CRUD, status, activity

- P2.1 Zod schemas for env-var owner credentials (email + bcrypt/argon2 hash),
  `lib/auth/session.ts`: `jose`-signed httpOnly JWT cookie issue/verify.
- P2.2 `POST /api/auth/login`, `POST /api/auth/logout` Route Handlers +
  minimal owner login page under `app/(owner)/login`.
- P2.3 Owner route/layout gate: unauthenticated requests to `app/(owner)/*`
  redirect to login; API routes under owner scope return 401 JSON.
- P2.4 `lib/projects/`: create/list/update/archive (soft) project functions +
  Zod input schemas. Route Handlers + minimal owner UI list/create page.
- P2.5 `shortRef` generation: sequential-per-project (`ASA-14` style),
  generated inside a DB transaction, unique per project. Vitest coverage for
  concurrency-safe increment logic.
- P2.6 `lib/workItems/`: create/list/get/update work item functions + Zod
  schemas for `type`, `status`, `priority`, `clientImpact` enums.
- P2.7 Status transition function with an explicit allowed-transition map;
  every transition writes an `activityEvents` row (`fromValue`/`toValue`).
  Vitest coverage of the transition table.
- P2.8 `requireProjectAccess(request)` helper in `lib/auth/` — single
  enforcement point. Owner bypasses via session; client path stubbed for
  Phase 4 but the function signature/contract is final now. Vitest coverage.
- P2.9 Activity timeline read path (function + minimal render) for a work
  item, interleavable with comments later.
- P2.10 Route Handler tests (Vitest, calling handlers directly or via a test
  server) for project CRUD, work item CRUD, and status transitions.

## Phase 3 — upload pipeline, capture UX, transcription

- P3.1 `lib/storage/`: provider-agnostic presign module wrapping
  `@aws-sdk/client-s3` + `s3-request-presigner`, driven by env vars only
  (endpoint, bucket, region, credentials) — no MinIO/R2-specific code outside
  this module.
- P3.2 `POST /api/uploads/presign`: creates `attachments` row
  (`uploadStatus=pending`), random storage key (never derived from filename),
  enforces size limits per kind (25 MB general, reject executable content
  types) and returns a presigned PUT URL.
- P3.3 `POST /api/uploads/complete`: marks `uploadStatus=complete`, records
  real dimensions/duration where applicable. Daily cleanup route/script
  deletes rows stuck `pending` > 24h.
- P3.4 Presigned GET for private object serving (short-lived, per request);
  confirm bucket policy stays private end to end.
- P3.5 Clipboard paste component: paste handler for submit form + comment
  box, immediate thumbnail + upload progress ring, multi-image, drag/drop and
  file-input fallback, mobile camera/gallery affordance.
- P3.6 Voice memo component: `MediaRecorder`, record/timer/level meter,
  stop/playback/re-record/discard, 3 min cap enforced client + server side,
  iOS Safari mime fallback (`audio/webm` -> `audio/mp4`) detected at runtime.
- P3.7 `TranscriptionProvider` interface + no-op default implementation.
  `POST /api/attachments/{id}/transcribe`: sets `pending`, calls provider,
  stores text/`done`/`failed`. Transcript UI: collapsible, under audio
  player, included in search payload.
- P3.8 File attachment (non-image/audio) upload path: type icon, size,
  download link via presigned GET.
- P3.9 Playwright e2e: anonymous submit with an attachment (first of the two
  required critical paths) — can use a stub project/link until Phase 4 ships
  the real client UI, or be sequenced after P4 if that's cleaner; record the
  actual choice in `docs/decisions.md`.

## Phase 4 — access links, client-facing UI

- P4.1 `projectAccessLinks`: create/list/revoke functions, token generated
  client-side-unreadable and only its hash stored. Owner UI to manage links
  (label, `canViewAllItems`, expiry, revoke).
- P4.2 `/p/{token}` entry: sets scoped httpOnly cookie granting project
  access, 404 on invalid/revoked/expired token. `requireProjectAccess` now
  fully implements the client path from P2.8.
- P4.3 First-visit name/email capture (localStorage), attached to
  submissions/comments automatically thereafter.
- P4.4 Client landing: "Report something" CTA + existing items list with
  status, scoped by `canViewAllItems`.
- P4.5 Client submit form: Title, Description, Type, Impact, attachments
  only. Captures `environment` jsonb automatically. Confirmation screen shows
  `shortRef` and next-step hint (can add screenshots/comments later).
- P4.6 Client item detail + comment thread reusing paste/voice capture from
  Phase 3. `needs_info` visually distinct in the client's list.
- P4.7 Client-facing visual pass: calmer surface (larger text, fewer
  controls, no jargon, "request" never "ticket"), accessible (focus rings,
  labels, `aria-live`).
- P4.8 Vitest: access scoping (revoked/expired/wrong-project) thorough
  coverage. Playwright: access-link revocation returns 404 (second required
  critical path).

## Phase 5 — owner board, filters, search, shortcuts

- P5.1 Board data layer: TanStack Query polling, list work items with
  filters (project, type, status, impact, submitter, has-attachments,
  free-text search across title/description/comments/transcripts).
- P5.2 Kanban view grouped by status with drag-and-drop + keyboard-reachable
  alternative; dense list view toggle.
- P5.3 Item detail side panel (no route change), optimistic status updates,
  toast-with-undo on failure.
- P5.4 Bulk select + bulk status change.
- P5.5 Keyboard shortcuts: `n`, `/`, `j`/`k`, `Esc`, `1`-`6`.
- P5.6 Full-text search wired to the generated `tsvector`/search table from
  P1.6, verified against comment/transcript content too.

## Phase 6 — comments, notifications, export, polish

- P6.1 Threaded comments on items (owner + client authors), same
  paste/voice capture, activity timeline interleaved with comments.
- P6.2 `Notifier` interface: no-op default + ntfy implementation, fired on
  new item / new client comment, coalesced over a few minutes.
- P6.3 `EmailSender` interface: console default + Resend implementation,
  optional client email on status change to `ready_to_test`/`done`.
- P6.4 CSV + markdown export of current filtered board view, attachments as
  links.
- P6.5 Polish pass: empty states with a suggested action everywhere, loading
  skeletons, dark mode QA, mobile QA (including iOS Safari recording flow),
  lightbox with keyboard nav for image thumbnails.

## Phase 7 — deployment docs

- P7.1 README: Vercel environment variables, running migrations against a
  remote database, swapping storage/DB provider with env-var changes only,
  local dev instructions (`docker compose up` + `npm run dev`, zero cloud
  accounts).
- P7.2 Final `npm run verify` from a clean checkout; verify every acceptance
  criterion in `SPEC.md` by actually running it; write `SUMMARY.md`; only
  then create `.agent/DONE`.
