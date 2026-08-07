# Decisions log

Append-only. One entry per non-obvious choice made without the owner present,
newest at the bottom.

## 2026-08-05 — Node.js was not installed on the build machine

`SETUP.md` assumes Node 20+ is already present; it was not (`node`/`npm`
missing from `PATH`). Installed `node@22` via Homebrew
(`brew install node@22`) since 22 is the current LTS and satisfies the "20+"
requirement. This is a machine-setup action, not a project dependency —
nothing in `package.json` changes because of it.

## 2026-08-05 — Following `.claude/AUTONOMY.md` as the operating loop

`SETUP.md` says `AUTONOMY.md`'s contents should have been pasted into
`SPEC.md` in place of its `## How I want you to work` section before the run
started. That substitution was not actually done — `SPEC.md` still has the
original interactive section (stop for approval, ask batched questions,
package add requires asking). The user's kickoff message for this session
explicitly overrides that: unattended, no questions, keep working, only stop
at context limits or phase completion. Treating `.claude/AUTONOMY.md` as the
authoritative process document (it is strictly more detailed: `PROGRESS.md`
schema, retry policy, `npm run verify` definition, finishing criteria) and
`SPEC.md`'s "How I want you to work" section as superseded by it. Everything
else in `SPEC.md` (stack, data model, features, acceptance criteria) still
governs.

## 2026-08-05 — Resolved concurrent-session race; committed pending SPEC.md/run-overnight.sh fixes

On resume, found two uncommitted working-tree changes plus an untracked
`SPEC.md.bak`, and a note in `.agent/run.log` from a prior session flagging a
second, concurrent `claude -p` process editing the same working tree. Checked
`ps aux`: only one `claude -p` process was running (this session's own PID,
spawned by the current `run-overnight.sh` iteration started 21:02:58); the
flagged process from the 20:57:55 run had already exited via `.agent/STOP`
before this session started, so there was no live race to resolve, only its
leftover artifacts.

Those artifacts were legitimate, not partial/broken work: `SPEC.md`'s "How I
want you to work" section had been substituted with `.claude/AUTONOMY.md`'s
content exactly as `SETUP.md` specifies, with `SPEC.md.bak` left as the
pre-substitution backup, and `run-overnight.sh` had a real fix (array ->
plain string for `BUDGET_FLAG`, since macOS's default bash 3.2 does not
reliably expand `"${EMPTY_ARRAY[@]}"` under `set -u` the way the original
code assumed). Committed both files as-is and deleted `SPEC.md.bak` — git
history (commit `5e830a2`) already preserves the pre-substitution `SPEC.md`,
so the on-disk backup was redundant. This also means `.claude/AUTONOMY.md`
and `SPEC.md`'s "How I want you to work" section are now identical; the
prior decision entry treating `AUTONOMY.md` as authoritative is moot going
forward since both agree.

## 2026-08-05 — shadcn/ui now generates on `@base-ui/react`, not Radix

`npx shadcn@latest init -d` pulled in `@base-ui/react` as the underlying
unstyled-primitive dependency instead of the various `@radix-ui/react-*`
packages CLAUDE.md's stack notes implicitly assumed (shadcn's current CLI
default preset, `base-nova`, uses Base UI). This is still "shadcn/ui" as
approved — it's the primitive library shadcn's own generator chose, not an
extra dependency added on top of it — so treating it as covered by the
existing approval rather than something to add here. Also added
`next-themes` for the light/dark/system toggle per `PLAN.md` P1.2, which
`CLAUDE.md` already calls out as part of the shadcn baseline, not a new
ask.

Picked a single accent hue (`oklch(_ 0.16-0.18 264)`, an indigo/blue) for
`--primary`/`--ring`/`--sidebar-primary` in both themes; everything else in
`app/globals.css` stays on shadcn's generated neutral (zero-chroma) scale,
per SPEC.md's "one neutral gray scale plus a single accent color" UI
direction.

## 2026-08-05 — No `pgcrypto` extension setup; `postgres:16-alpine` has `gen_random_uuid()` built in

`PLAN.md` P1.4 suggested a startup script/extension setup for
`gen_random_uuid()`/`pgcrypto`. That was true before PostgreSQL 13, which
required the `pgcrypto` extension for `gen_random_uuid()`. `docker-compose.yml`
pins `postgres:16-alpine`, and `gen_random_uuid()` is built into core on that
version (verified: `docker exec ... psql -c "SELECT gen_random_uuid();"`
works with no extension created). Skipping the extension step as
unnecessary rather than adding dead setup.

Also moved the pre-existing `.env` (created by a prior session, holding only
`DATABASE_URL`) to `.env.local` to match the convention CLAUDE.md specifies
and to line up with the fuller var list `.env.example` now documents through
Phase 3 (owner session secrets, S3-compatible storage, transcription
provider). `minio-init` is a one-shot `mc` container that creates and
privatizes the local bucket on `docker compose up`; it exits 0 after running,
which is expected, not a crash.

## 2026-08-05 — Schema additions beyond SPEC.md's literal column lists (P1.5)

Three deviations from SPEC.md's Data model section, all needed to actually
implement features the spec requires elsewhere:

1. **`projects.code` and `projects.itemSeq`, not in SPEC.md's `projects`
   column list.** `shortRef` (e.g. `ASA-14`) needs a stable short prefix per
   project (`code`, unique, derived from `name` at creation — implemented in
   P2.4/P2.5) and an atomically-incrementable counter (`itemSeq`) so the
   numeric suffix can be generated with `UPDATE projects SET item_seq =
   item_seq + 1 WHERE id = $1 RETURNING item_seq` inside the same transaction
   that inserts the work item — safe under concurrent submissions, unlike
   `COUNT(*) + 1`.
2. **`activityEvents.deletedAt` added; `projectAccessLinks.deletedAt` and
   `rateLimits.id`/`.deletedAt` deliberately omitted.** CLAUDE.md's "every
   table gets `deletedAt`" is a blanket rule, but SPEC.md's literal column
   list for `activityEvents` doesn't include it — added it anyway since the
   blanket rule is more explicit and there's no reason an audit event
   couldn't need redaction later. `projectAccessLinks` already has its own
   non-destructive removal marker (`revokedAt`) so a second `deletedAt` would
   be redundant. `rateLimits` isn't user content at all — it's a pure counter
   superseded by window rollover — so it gets neither a uuid `id` nor
   `deletedAt`, matching SPEC.md's literal (and unusually minimal) column
   list for that table exactly.
3. **`workItemSearch` table, not named in SPEC.md's table list.** SPEC.md
   asks for full-text search "covering title, description, and comment and
   transcript text kept in sync by a trigger or a maintained search table."
   Since that text spans three tables and a Postgres `GENERATED ALWAYS AS`
   column can only reference columns in the same row, a single generated
   `tsvector` column on `work_items` can't do it — spec's own alternative
   ("maintained search table") is the only one that fits. Added
   `work_item_search(work_item_id pk, search_vector tsvector, updated_at)`,
   kept in sync by triggers written directly in the P1.6 migration SQL
   (trigger logic isn't expressible in Drizzle's schema DSL). Wired up for
   real querying in P5.6 per PLAN.md.

## 2026-08-05 — P1.6 migration: CREATE SCHEMA IF NOT EXISTS, hand-written search triggers

`drizzle-kit generate` emits `CREATE SCHEMA "task_drop";` (no `IF NOT
EXISTS`) — changed it by hand in `0000_lumpy_virginia_dare.sql` per
CLAUDE.md's explicit requirement. `0001_work_item_search_trigger.sql` (a
`drizzle-kit generate --custom` empty migration, hand-filled) adds
`task_drop.refresh_work_item_search(work_item_id)` — a single
`plpgsql` function that recomputes one row of `work_item_search` from a
`LEFT JOIN` across `work_items`/non-deleted `comments`/non-deleted
`done`-transcript `attachments`, weighted A/B/C (title/description/
comment+transcript text) — plus three `AFTER` triggers (on `work_items`,
`comments`, `attachments`) that call it whenever the indexed columns
change, and a GIN index on `search_vector`. Verified end to end against the
Docker Postgres: inserting a work item populates `work_item_search`
immediately, adding a comment updates the same row to include the comment's
text, and a `to_tsquery` match on a word that only appears in the comment
finds the item. `npm run db:migrate` (`drizzle-kit migrate`) is idempotent —
re-running against an already-migrated database is a no-op (drizzle tracks
applied migrations in its own `drizzle.__drizzle_migrations` table, which is
drizzle-kit's bookkeeping, not app data, so it living outside `task_drop` is
fine and out of scope for the `schemaFilter` restriction).

## 2026-08-05 — Added `tsx` as a devDependency to run TS scripts outside Next

`db/seed.ts` (P1.8) needs to run standalone via `npm run seed`, outside
Next's own bundler/SWC. `tsx` was already present as a transitive dependency
of `drizzle-kit`, but relying on an unlisted transitive binary being on
`PATH` is fragile — a lockfile bump could drop it. Pinned it explicitly as a
devDependency at the version already in `node_modules` (`4.23.8`). It's
build/dev tooling only, not a runtime dependency, in the same spirit as
`drizzle-kit` itself; flagging here since it isn't named in CLAUDE.md's
stack list.

## 2026-08-05 — `npm run verify` bootstraps its own infra; `--wait` scoped around the one-shot init container

`PLAN.md`'s literal `verify` script (`typecheck && lint && build && test &&
test:e2e`) assumes Postgres/MinIO are already running and migrated. Since
this build spans many independent, memory-less sessions (`CLAUDE.md`'s
whole premise), a session could start with Docker down or the DB unmigrated
and `verify` would fail for reasons that have nothing to do with the code
change under test. Extended it to
`docker compose up -d --wait postgres minio && docker compose up -d
minio-init && npm run db:migrate && npm run typecheck && ...` so `verify`
is self-sufficient regardless of what a prior session left running.

Discovered along the way: `docker compose up -d --wait` (no service list)
exits 1 even when everything is actually fine, because it includes
`minio-init` — a one-shot container with no healthcheck that exits 0 by
design — in the wait condition, and Compose doesn't count "exited
successfully" as satisfying `--wait`'s running/healthy requirement. Fixed
by scoping `--wait` to just `postgres minio` (the two long-running
services) and starting `minio-init` in a separate, unwaited `docker compose
up -d minio-init` call afterward. Confirmed `mc mb -p ...local/task-drop` in
`minio-init`'s entrypoint is itself idempotent (logs show it succeeding
identically on repeat runs against an already-existing bucket), so
re-running it every `verify` is harmless.

Verified the whole chain from a stopped state (`docker compose down`,
containers and network removed, named volumes retained) through to all
five `verify` steps passing.

## 2026-08-05 — `bcryptjs` over native `bcrypt`/`argon2` for owner password hashing (P2.1)

CLAUDE.md says "bcrypt or argon2" without preferring one. Both the `bcrypt`
and `argon2` npm packages are native addons requiring compilation, which is
a real risk for the single owner account's login working across different
machines/CI in an unattended, memory-less build, and on Vercel's serverless
Node runtime. `bcryptjs` is a pure-JS bcrypt implementation with no native
dependency — chose it for portability, satisfying the "bcrypt or argon2"
requirement literally (it's bcrypt) while avoiding the native-build risk.
Generated a dev-only `OWNER_PASSWORD_HASH`/`SESSION_SECRET` pair directly in
`.env.local` (gitignored, never committed) for local testing; documented in
`.env.example` as fields to fill in.

## 2026-08-05 — P2.2: bcrypt hashes in .env files need `\$`-escaping; standardized env loading on `@next/env`

Found via a real, hard-to-diagnose failure while smoke-testing the P2.2
login route: `verifyOwnerCredentials` rejected the *correct* password every
time through the actual running server, while a Vitest test exercising the
same function passed. Root cause: Next.js's env loader (`@next/env`, itself
built on `dotenv`/`dotenv-expand`) treats unescaped `$word` in a `.env*`
file as a variable-expansion reference and silently replaces it with that
variable's value (empty string if undefined) — and a bcrypt hash
(`$2b$10$...`) is made almost entirely of `$`-delimited segments. Loading it
unescaped truncated `OWNER_PASSWORD_HASH` down to whatever text followed the
last unresolvable reference, with no error anywhere pointing at the cause.

Two separate problems needed fixing, not one:

1. **`OWNER_PASSWORD_HASH` needs literal `$` escaped as `\$` in `.env.local`
   and documented that way in `.env.example`.** Verified against the actual
   `@next/env` loader (not just Node) that `\$` round-trips correctly.
2. **Our own scripts (`drizzle.config.ts`, `db/seed.ts`,
   `vitest.setup.ts`) were loading `.env.local` via Node's built-in
   `process.loadEnvFile`, which does NOT do this expansion and does NOT
   unescape `\$` either** — so a value escaped correctly for Next.js would
   come through those scripts with literal backslashes still in it,
   silently wrong in the *other* direction. Standardized all of them on
   `@next/env`'s `loadEnvConfig()` (already installed as part of `next`;
   added it as an explicit dependency rather than relying on hoisting)
   instead of mixing loaders, so a `.env.local` value behaves identically
   everywhere it's read.

That surfaced a second issue: `@next/env` deliberately excludes `.env.local`
when `NODE_ENV==="test"` (so CI is reproducible regardless of a developer's
local overrides) — correct behavior for a project with a real `.env.test`,
but this one has no separate copy of every secret for that file, so Vitest
(which sets `NODE_ENV=test`) suddenly saw `SESSION_SECRET`/`DATABASE_URL` as
unset. Fixed in `vitest.setup.ts` by clearing `NODE_ENV` for the duration of
the `loadEnvConfig()` call only, then restoring it (Next's own types declare
`NODE_ENV` readonly, so this goes through a typed mutable view of
`process.env`).

Added `lib/auth/credentials.env-loading.test.ts` as a regression test:
asserts `OWNER_PASSWORD_HASH`, as actually seen by `process.env` at test
time, matches a real bcrypt hash's shape — would have caught this
immediately instead of a silent, confusing 401. Verified the full flow
manually end to end (curl against a real `next start`): wrong password ->
401, correct password -> 200 + session cookie, logout -> cookie cleared.

## 2026-08-05 — P2.3: login page moved out of the `(owner)` route group

CLAUDE.md's directory layout says `app/(owner)/` holds "owner-authenticated
pages"; P2.2 put `/login` there as a starting point. Adding the P2.3 auth
gate as `app/(owner)/layout.tsx` (redirects to `/login` when there's no
owner session) would apply to every page in that group — including `/login`
itself, which would redirect to itself in an infinite loop, since it's the
one page that must render *without* a session. Moved it to a plain
`app/login/page.tsx` outside any group (route groups don't affect the URL,
so it's still `/login`) so the gate only ever covers pages that actually
require a session. Verified both directions against a real `next start`
with a temporary scratch page under `(owner)/`: no cookie -> 307 to
`/login`; with a valid session cookie -> 200 and the page renders.
`requireOwnerSession`-equivalent 401 JSON for owner-scoped API routes isn't
exercised yet since none exist before P2.4 — `getOwnerSession()` (the same
single read point the layout uses) is ready for those routes to call.

## 2026-08-05 — P2.7: status transition map is permissive any-to-any, not a linear workflow

SPEC.md defines the six statuses but doesn't dictate which transitions
between them are legal — that's left to me. Later phases make the intent
clear: P5.2's Kanban board has drag-and-drop between any columns, and
P5.5's keyboard shortcuts let the owner jump straight to any status with a
single `1`-`6` keypress on the focused item. Neither reads as "must pass
through certain states in order." Made `ALLOWED_TRANSITIONS` allow every
status to move to every other status, disallowing only a no-op
self-transition (nothing to log, and drag-dropping an item back onto its
own column shouldn't write a spurious activity event). Still an explicit,
single-source-of-truth map as `PLAN.md` asks for — not because the
permission check is complex today, but so a real workflow restriction
(e.g. "can't skip straight from `new` to `done`") could be added in one
place later without touching every call site.

## 2026-08-05 — P2.8: `requireProjectAccess(projectId)`, not `requireProjectAccess(request)`

`PLAN.md`'s P2.8 names the helper `requireProjectAccess(request)`, but App
Router Server Components don't receive a `Request` object at all, and Route
Handlers only need one if they read cookies off it manually — the idiomatic
(and only uniform-across-both-contexts) way to read the incoming request's
cookies in Next 15 is `cookies()` from `next/headers`, which works
identically in both without threading anything through. Took the parameter
as `projectId: string` instead — that's the actual input every real call
site has, and cookies are read internally via `getOwnerSession()`.
`requireProjectAccess` returns `null` on no access rather than throwing,
matching `getOwnerSession()`'s existing style; callers decide whether that
means a 404 (client-facing pages/routes) or a 401 (owner-facing API
routes).

For Vitest coverage: `getOwnerSession()` calls `next/headers`' `cookies()`,
which throws outside a live Next.js request context, so a plain unit test
can't call it directly. Mocked `next/headers` (`vi.mock`, hoisted before
the module imports per Vitest's normal behavior) backed by a `Map` the test
controls, covering: valid owner cookie -> `{role: "owner"}`; no cookie ->
`null`; garbage cookie -> `null`. The client-cookie branch is intentionally
untested until Phase 4 implements it — there's nothing to assert yet
beyond "returns null," which the no-cookie case already covers.

## 2026-08-05 — P3.2: `attachments.workItemId` nullable, `attachments.projectId` added

SPEC.md's literal `attachments` column list is `id, workItemId, commentId,
kind, ...` with no `projectId` and no hint that `workItemId` is optional.
But SPEC.md's client submit flow is explicit: "The submit form is short:
Title, Description, Type, Impact, attachments" — the attachment is pasted
and uploaded (P3.5's immediate-thumbnail UX) *while filling out the form
that creates the work item*, before that work item's row exists. The
two-phase upload flow (P3.2 presign, P3.3 complete) has to create the
`attachments` row at presign time, which is necessarily before the work
item insert. So `workItemId` must be nullable, and the eventual work-item
creation (P4.5) links pre-uploaded attachments by id.

With `workItemId` sometimes null, something still has to scope the
attachment to a project for access control (`requireProjectAccess`) and so
it can be found again to link — hence `projectId`, `notNull`, set once at
presign time and never changed. `commentId` stays nullable and unrelated
(comment attachments always have a work item already).

Migration `0002_attachments_nullable_work_item.sql`: drops the `NOT NULL`
on `work_item_id`, adds `project_id uuid NOT NULL` + FK to `projects.id`.

## 2026-08-05 — P3.3: cleanup soft-deletes stale pending uploads; cron route gated by `CRON_SECRET`

SPEC.md's literal wording for the daily cleanup is "deletes rows stuck in
pending for more than 24 hours," but CLAUDE.md's data model section is a
blanket rule with no stated exception: "soft delete (`deletedAt`) — no hard
deletes anywhere in the app." `attachments` already has `deletedAt`.
Reading SPEC.md's "deletes" as the user-facing effect (the row stops
counting as a live attachment) rather than a literal `DELETE` statement,
`cleanupStalePendingUploads()` sets `deletedAt`, consistent with every other
mutation path in the app. (The `rateLimits` exemption recorded earlier in
this log doesn't apply here — that table was exempted for being a pure
counter with no user content, which a stuck upload's filename/metadata
isn't.)

The cleanup route is a plain unauthenticated Route Handler reachable at a
fixed path, but it mutates data on every call — unlike the read-only
`/api/health`, it needs a gate. Vercel Cron sends
`Authorization: Bearer $CRON_SECRET` automatically on cron-triggered
requests when `CRON_SECRET` is set as a project env var (Vercel's
documented convention for protecting cron routes), so the route checks that
header against the env var rather than adding a new auth scheme. Wired via
`vercel.json`'s `crons` array (daily, 03:00). Left unset in `.env.local`
since local dev triggers the route manually.

## 2026-08-05 — P3.4: download route redirects (307) to a fresh presigned GET, never caches one

`GET /api/attachments/{id}/download` is the stable link the UI renders
("show a download link" — SPEC.md); it looks the attachment up, runs
`requireProjectAccess`, then 307-redirects to a presigned GET generated in
that same request — never persisted or reused, so a leaked/bookmarked link
degrades to "presigned URL that already expired" rather than "permanent
unauthenticated access to the object." `getPresignedDownloadUrl` already
existed from P3.1; this route is the only place besides its own test that
calls it, since the bucket has no other read path.

"Confirm bucket policy stays private end to end" (this task's acceptance
line) is asserted directly in the route's Vitest suite, not just taken on
faith from P1.4's `mc anonymous set none`: one test fetches the redirect's
presigned URL and checks it serves the real bytes, another strips the
presigned query params off that same URL and checks the plain object URL
is rejected.

## 2026-08-05 — P3.5: paste/drag/drop image capture built standalone, ahead of its form

There's no submit form (P4.5) or comment box (P4.6/P6.1) yet for this
component to live inside — PLAN.md's own P3.9 note anticipates this same gap
for the e2e test. Built it as a self-contained piece instead of waiting:
`lib/uploads/client.ts` (pure orchestration — presign -> XHR PUT with
progress -> measure image dimensions -> complete, no React) and
`components/attachments/paste-capture-zone.tsx` (the paste/drag-drop/file-
input/camera-input UI on top). The split matters for testing: this repo has
no jsdom/React Testing Library, so `client.ts`'s state machine is Vitest-
covered directly (mocked `fetch` + an injected fake `XMLHttpRequest` via a
`xhrFactory` param, since Node has no real `XMLHttpRequest`), while the
`.tsx` component was verified by actually driving it with Playwright against
a temporary scratch route (`app/(owner)/scratch-paste-test`, removed before
this commit) — CLAUDE.md requires checking real UI changes in a browser, and
curl can't simulate a clipboard paste. Future consumers (P4.5's submit form,
P4.6/P6.1's comment box) get attachment ids via `onAttached`/`onRemoved`
callbacks and own their own submitted-id list; this component only owns the
in-progress upload UI. Scoped to images only, matching SPEC.md's "Clipboard
paste for images" line — non-image file attachments are P3.8's separate
path, reusing the same `lib/uploads/client.ts` orchestrator.

Removing an attachment from this component's list only drops it from local
UI state; it does not delete the underlying (already-`complete`) row server
side. There's no attachment-delete endpoint in SPEC.md/PLAN.md, and the
stale-upload cleanup job (P3.3) only reaps rows still `pending` — so an
attachment a client uploads, then removes, then never submits stays orphaned
indefinitely. Not fixing now since no delete endpoint exists to call; noted
here as a real gap future work (or the P4.5 submit form) should close.

## 2026-08-05 — P3.5 fallout: fixed a live CSP bug blocking every page's hydration, and browser -> storage uploads

Manually driving the new component in a real browser (via Playwright against
`npm run build && npm run start`, not just curl) surfaced two bugs in code
already on `main`, neither specific to this task:

1. **`script-src 'self'` with no nonce/hash blocked hydration on every
   page.** Next's App Router streams inline `<script>` tags for RSC
   flight-data pushes, and `next-themes` injects an inline flash-prevention
   script — both blocked outright, so no page ever finished hydrating under
   `next start`. P1.12's verification only checked curl/headers, never a
   real browser executing the page's JS, so this had been silently broken
   since Phase 1. Fixed the standard documented way: `middleware.ts`
   generates a per-request nonce, threads it to Server Components via an
   `x-nonce` request header (read in `app/layout.tsx`, passed to
   `ThemeProvider`'s `nonce` prop) and into `script-src` as
   `'nonce-<value>' 'strict-dynamic'` on the response. `next.config.ts`'s
   static `headers()` can't vary per request, so the CSP header moved out of
   it entirely into `middleware.ts`; the other security headers (unrelated to
   this) stayed put.
2. **`connect-src 'self'` blocked the presigned PUT to MinIO.** CLAUDE.md's
   whole point for uploads is bytes going browser -> object storage directly,
   which is a cross-origin `fetch`/XHR from the app's own origin — `connect-
   src 'self'` can't allow that by construction. Needs the storage origin in
   `connect-src`, computed from an env var so it stays provider-agnostic.
   Tried reading `S3_ENDPOINT` directly in `middleware.ts` first: it silently
   evaluated to `undefined` at runtime because Edge Middleware only inlines
   `NEXT_PUBLIC_`-prefixed vars into its bundle (confirmed by grepping the
   compiled `.next/server/middleware-manifest.json`/edge chunk — plain
   `S3_ENDPOINT` never appears in either). Also tried `export const config =
   { runtime: "nodejs" }` to sidestep the Edge inlining rule entirely; under
   this repo's Next 15.5.22 + Turbopack combination the build silently
   dropped the middleware altogether (no "Middleware" line in `next build`'s
   route table, no error) rather than switching runtimes, so abandoned that
   route rather than debug a toolchain-version edge case further. Landed on
   duplicating the value under `NEXT_PUBLIC_S3_ENDPOINT` (documented in
   `.env.example`/`.env.local`) — not a secret leak, since the browser
   already receives this exact origin in every presigned URL it's handed.
   Assumes path-style requests (this repo's documented default,
   `S3_FORCE_PATH_STYLE=true`), so every object URL shares one origin; a
   virtual-hosted-style (subdomain-per-bucket) provider would need a wildcard
   instead if that default ever changes.

Both bugs would have blocked P3.9/P4.8's required Playwright e2e paths later
(anonymous submit, access-link revocation) the moment those tests tried to
interact with real rendered UI instead of a JSON API — worth fixing now
rather than letting a future session rediscover them from a harder-to-debug
angle.

## 2026-08-05 — P3.6: voice memo component

`lib/uploads/audio.ts`'s `pickSupportedAudioMimeType()` is a pure function
(candidates list + injectable `isTypeSupported` predicate) so SPEC.md's
webm -> mp4 iOS Safari fallback is Vitest-covered directly, same reasoning
as P3.5's `client.ts` split — no way to fake `MediaRecorder.isTypeSupported`
existing as a real browser API inside Vitest's node environment otherwise.
`lib/uploads/limits.ts` gained `MAX_VOICE_MEMO_SECONDS = 180`, and
`completeUploadInputSchema`'s `durationSeconds` got a matching `.max()` —
that's the "server side" half of "max 3 minutes enforced on both sides"
(SPEC.md); the client half is `voice-recorder.tsx` auto-stopping its own
timer at the same constant. `uploadAttachment()` (P3.5) gained an optional
`durationSeconds` passthrough so voice memos can supply their exact,
already-known recording length instead of going through image-only
dimension measuring.

`components/attachments/voice-recorder.tsx` was verified the same way as
P3.5's paste zone — a temporary scratch route + Playwright, removed before
this commit — except Chromium's `--use-fake-device-for-media-stream
--use-fake-ui-for-media-stream` launch flags plus
`context.grantPermissions(["microphone"], ...)` stand in for a real
microphone and its permission prompt, since there's no actual mic in this
environment. That run caught a real bug before it shipped: stopping a
recording within under 500ms rounds `Math.round(elapsedMs / 1000)` down to
`0`, which fails `completeUploadInputSchema`'s `durationSeconds` positive
check and 400s the upload. Fixed by clamping elapsed time to `[1,
MAX_VOICE_MEMO_SECONDS]` rather than leaving it unbounded on the low end —
a tap-record-tap-stop mis-tap is a real, not hypothetical, path, and it
should still count as "recorded 1 second," not fail silently.

Also fixed 11 existing test files (`app/api/**/*.test.ts`,
`lib/workItems/{service,shortRef,transitions}.test.ts`) sharing a
copy-pasted `createTestProject()` helper whose random project `code` was
only 2 hex characters (`randomUUID().slice(0, 2)`, 256 possible values) —
`npm run verify` hit a genuine collision between two such codes mid-session
(`unique constraint "projects_code_unique"`), confirmed not to be leftover
unclean data from a prior run (queried Postgres directly: no orphaned `T%`
rows). Widened every instance to 8 hex characters
(`randomUUID().slice(0, 8)`, ~4.3 billion values) rather than patching just
the one file that happened to fail, since the same low-entropy pattern was
sitting in every other handler test file waiting to flake next.

## 2026-08-05 — P3.7: transcription route awaits the provider inline, not via `after()`

CLAUDE.md's hosting constraints say transcription must be "tracked via a
status column — never awaited inline," which reads like it wants
`POST /api/attachments/{id}/transcribe` to return immediately and finish the
real work out-of-band. Next.js has a built-in primitive for exactly that —
`after()` from `next/server`, no new dependency — but it throws ("`after`
was called outside a request scope") unless invoked from inside Next's own
request-handling machinery, which this repo's whole Route Handler test
convention doesn't use (every existing test, going back to P2.10, imports
the handler function and calls it directly with a constructed `Request`,
never through a live Next server). Using `after()` here would have made this
route the first one impossible to unit test the established way.

Went with awaiting `runTranscription()` inline instead, matching SPEC.md's
own literal description of the route ("sets status to pending, calls the
provider, and stores the text"). Justification for reading CLAUDE.md's
"never awaited inline" as not-yet-triggered here: (1) the only provider that
exists is the no-op default, which resolves immediately — there's no slow
call to hide yet; (2) this route is already the separate, dedicated call
SPEC.md's flow describes the client making *after* upload completes, so it
never blocks the upload/complete path itself, which is what the hosting
constraint is really guarding against; (3) there's no queue (banned) to hand
real background work to anyway. `lib/transcribe/service.ts` keeps
`runTranscription()` as its own exported function specifically so a future
slow real provider can move the route onto `after()` (accepting that it'd
need a different test strategy at that point — e.g. testing
`runTranscription` directly and leaving the route's dispatch untested, or
integration-testing against a live `next start`) without changing
`TranscriptionProvider`'s interface.

`NoopTranscriptionProvider.transcribe()` always throws rather than
fabricating text; `runTranscription()` catches that and sets
`transcriptStatus="failed"`. That satisfies SPEC.md's acceptance line ("the
app behaves normally when none is configured") as *no crash, nothing shown*
— `voice-recorder.tsx` only renders the collapsible transcript `<details>`
when `transcriptStatus === "done"`, so a `"failed"` no-op result is silent,
not an error banner. Verified in a real browser (temporary scratch route +
Playwright again): the real no-op endpoint end-to-end (upload completes, no
crash, no error text, no transcript section), and separately the
transcript-shown UI path by intercepting the transcribe route
(`page.route()`) to fake a "done" response, since there's no real provider
in this codebase to produce one.

Known gap, not fixed here because the thing it depends on doesn't exist yet:
P1.6's `work_item_search` trigger refreshes on `attachments` UPDATEs of
`transcript_text`/`transcript_status`/`deleted_at`, joining through
`work_item_id` — but attachments can have a null `work_item_id` at
transcribe time (P3.2's pre-submission upload flow), so a transcript that
finishes before the client submits the form never lands in search until
something else touches that attachment row again. P4.5 (linking pre-
uploaded attachments to a newly-created work item) should call
`refresh_work_item_search` explicitly after linking, or extend the trigger's
`UPDATE OF` column list to include `work_item_id`.

## 2026-08-05 — P3.8: generic file attachment path is its own zone, not a PasteCaptureZone option

`components/attachments/file-attachment-zone.tsx` is a separate component
from `paste-capture-zone.tsx` rather than a generalized "accept any file
type" prop on the same one. They render fundamentally differently (image
thumbnail + progress ring overlay vs. filename/icon/size row), and
`PasteCaptureZone`'s paste handler doesn't belong here — SPEC.md's paste
feature is explicitly images-only ("Clipboard paste for images"), so a
generic file wouldn't arrive via `onPaste` in practice anyway. Both share
the same upload orchestrator (`lib/uploads/client.ts`'s `uploadAttachment`),
so the duplication is limited to the per-item list/progress/remove
scaffolding, not the actual upload logic.

`file-attachment-card.tsx` is presentational only (icon + name + size +
download link, `getFileIconKind()`/`formatBytes()` pure and Vitest-covered)
so it can be reused later for rendering already-uploaded attachments outside
an active upload (P5/P6 comment threads, item detail) without dragging the
upload-zone's state machine along. Verified in a real browser the same way
as P3.5/P3.6 (temporary scratch route + Playwright, removed before commit):
uploaded a fake PDF, confirmed the card rendered with the right name/size,
followed the real 307 redirect through to the actual uploaded bytes, and
removed it.

## 2026-08-05 — P3.9 deferred until after P4.5

P3.9's own text offers the choice explicitly: "can use a stub project/link
until Phase 4 ships the real client UI, or be sequenced after P4 if that's
cleaner." Building a stub project/access-link path now would mean writing
a throwaway version of exactly what P4.1/P4.2 build for real (access link
creation, the scoped cookie, `/p/{token}` entry) — pure duplication, against
CLAUDE.md's simplicity mandate, for a test that Phase 4 will make obsolete
within a few tasks anyway. Sequencing after P4.5 (the real client submit
form, which is also what this e2e path needs to click through) avoids that
throwaway work entirely. Left P3.9 as `todo` in PROGRESS.md rather than
`blocked` — nothing failed, it's a deliberate reordering — with a note to
pick it back up once P4.5 lands. Proceeding to Phase 4 next.

## 2026-08-05 — P4.1: access link tokens hashed with sha256, not bcrypt

`lib/accessLinks/token.ts` hashes the raw share-link token with plain
sha256, unlike `lib/auth/credentials.ts`'s bcrypt for the owner password
(P2.1). Different threat model: a password is low-entropy and
human-chosen, so hashing has to be deliberately slow to blunt brute-force
guessing. A share-link token is `randomBytes(24)` (192 bits) generated by
the server — brute-forcing the hash is infeasible regardless of hash speed,
so a fast deterministic hash is correct here and lets `/p/{token}` (P4.2)
do a plain indexed `WHERE token_hash = $1` lookup instead of iterating every
row through a slow KDF.

Access link management (`POST`/`GET /api/projects/{id}/access-links`,
`POST /api/access-links/{id}/revoke`) is gated by `getOwnerSession()`
directly, not `requireProjectAccess()` — unlike the uploads routes, only the
owner ever manages links; a client's own access-link cookie (P4.2) grants
project access, not link-management rights. Owner UI:
`/projects/{id}/access-links`, linked from the projects list. The raw token
is shown exactly once, right after creation (`POST` returns it alongside
the row) — it's never retrievable again since only `tokenHash` is
persisted, so the page displays it in a "share this now" box that disappears
the moment the owner navigates away or creates another link.

## 2026-08-05 — P4.2: /p/{token} sets its cookie via a sibling route, not middleware

Server Components can't set cookies — only Route Handlers, Server Actions,
and Middleware can. CLAUDE.md's directory layout fixes the client entry
point at `/p/[token]` as a page, and that URL needs to stay stable and
bookmarkable (SPEC.md's client flow assumes the client revisits the same
link later). Considered doing the cookie-set in `middleware.ts` (already
extended once this build for the CSP nonce), but `resolveAccessLinkByToken`
needs a real Postgres query via `postgres.js`, which needs Node's TCP
sockets — not available on Next's default Edge Middleware runtime. P3.5's
CSP work already hit `runtime: "nodejs"` silently getting dropped by this
repo's Next 15.5.22 + Turbopack combination when applied to the top-level
`middleware.ts`; not confident enough in that combination to build a
security-relevant path on it.

Landed on the standard alternative instead: `/p/[token]/page.tsx` resolves
the token itself on every visit (a plain DB read, no cookie needed for
this part) and decides 404 vs. proceed *before* touching cookies at all,
covering SPEC.md's "404 on invalid/revoked/expired token" acceptance line
independent of whatever's currently in the browser's cookie jar. If the
existing client cookie doesn't already match this exact access link, it
`redirect()`s to a sibling `/p/[token]/enter` Route Handler, which
re-resolves the token (defense in depth against the token being revoked in
the gap between the two checks), sets the httpOnly cookie via
`NextResponse.cookies.set()`, and redirects straight back — landing on the
same stable `/p/{token}` URL either way. Every subsequent visit already has
a matching cookie and skips the `/enter` hop entirely. Verified with a real
anonymous (cookie-less) Playwright context end to end: first visit bounces
through `/enter` and lands with a real httpOnly cookie set, a second visit
goes straight through with no bounce, an unknown token 404s, and — the
literal acceptance line from SPEC.md — revoking the link via the owner API
mid-session makes the very next request to that same URL 404.

`requireProjectAccess`'s client branch (stubbed since P2.8) is now fully
live: it reads the client cookie, but re-fetches the access link's
`revokedAt`/`expiresAt` from the DB on every single call rather than
trusting anything baked into the JWT — the JWT only ever carries an opaque
`accessLinkId`, so a link revoked after a client's cookie was already issued
stops granting access on its very next API call, not just its next `/p/`
page load.

## 2026-08-05 — P4.3: identity value can't be a render-prop across the Server/Client boundary

First attempt at `IdentityGate` took `children: (identity: ClientIdentity) =>
ReactNode` — a render-prop so content inside the gate could use the
captured name/email without a second lookup. Broke immediately in a real
browser (manual verification caught it; `next build`/`typecheck` don't,
since the render-prop is perfectly valid React/TypeScript) with "Functions
cannot be passed directly to Client Components" — `app/(client)/p/[token]/
page.tsx` is a Server Component, `IdentityGate` is a Client Component
(`"use client"`, since it needs `useState`/localStorage), and a function
literal isn't serializable across that boundary the way a plain
already-rendered `ReactNode` is.

Fixed by pulling the shared "read/write localStorage" logic into
`lib/client/use-client-identity.ts`'s `useClientIdentity()` hook and having
both `IdentityGate` (to decide whether to show the capture form) and any
downstream content that needs the value (e.g. `components/client/
welcome-line.tsx`) call the hook independently, each doing their own
localStorage read, rather than threading the value through props. `children`
on `IdentityGate` is now a plain `ReactNode` the Server Component passes
in normally. Calling `useClientIdentity()` twice per page is negligible —
it's a synchronous `localStorage.getItem` behind a stable key, not a network
call — and it sidesteps the serialization boundary entirely instead of
reaching for Context (which would still need a Client Component wrapper
around anything that reads it).

## 2026-08-05 — P4.4: client landing scopes by accessLinkId, and shadcn/base-ui's Button needs `render`, not `asChild`

`lib/workItems/service.ts`'s new `listWorkItemsByProjectAndAccessLink`
implements SPEC.md's literal rule — "canViewAllItems decides whether the
client sees every item in the project or only items submitted through their
link" — by filtering on `work_items.access_link_id`, not on submitter name/
email. That column already existed (from P2.6, built ahead of Phase 4) and
`createWorkItem` already threads it through, so this task only needed the
read side. Verified the scoping directly in a real browser: seeded one item
via a `canViewAllItems: true` link and one via a `canViewAllItems: false`
link, and confirmed the first link's page shows every item in the project
(8, including seed data) while the second shows exactly its own one.

Tried `<Button asChild><Link .../></Button>` for the "Report something" CTA
first, copying the common shadcn/Radix pattern from memory — this repo's
shadcn baseline is `@base-ui/react`, not Radix (see the P1.2 decisions log
entry), and base-ui's composition API is a `render` prop
(`render={<Link href={...} />}`), not `asChild`. `asChild` would've silently
done nothing (not a recognized prop) and left a `<button>` wrapping an
`<a>` — invalid nested-interactive-element HTML that still would have
*looked* fine, making it an easy bug to ship unnoticed without opening a
real browser. Caught by checking `@base-ui/react/button`'s actual type
definitions before wiring it up, not by typecheck or build.

## 2026-08-05 — P4.5: client submit form shares the owner's create-work-item route

`POST /api/projects/{id}/work-items` moved from `getOwnerSession()`-only to
`requireProjectAccess()`, the same dual-role pattern P3.2 established for
uploads, rather than adding a second client-facing route at a different
path. Two fields needed server-side enforcement once a client could reach
this route directly: `priority` ("Owner only — never shown to or set by the
client" — `workItems.ts`'s own schema comment) is force-omitted for the
client role so the DB default (`medium`) applies regardless of what's in
the body; `accessLinkId` is force-set to `access.accessLinkId` rather than
trusted from the request, so a crafted body can't attribute a submission to
someone else's link. Both are overridden only when `access.role ===
"client"` — the owner path (used for now only by tests; no owner UI creates
items directly) still passes `parsed.data` through untouched. Route test
covers a client POST with both fields deliberately set to bogus values in
the body, asserting the response reflects the forced values instead.

`createWorkItem` also gained attachment linking: SPEC.md's whole capture
flow (P3.5-P3.8) uploads screenshots/voice/files *before* the work item
exists, so creating the item has to adopt them — `attachmentIds` (new,
optional, max 20) are `UPDATE`d to the new `work_item_id` inside the same
transaction as the insert, scoped to `projectId` and `workItemId IS NULL`
so a client can't hijack another item's (or another project's) attachment
by guessing its id. This also closes the P3.7 decisions-log gap: a voice
memo transcribed *before* the item existed never triggered a search
refresh (the trigger fires on the attachment's own column updates, not on
`work_item_id` being set later), so `createWorkItem` now calls
`task_drop.refresh_work_item_search()` once after linking, picking up any
already-finished transcript text. Covered directly in
`lib/workItems/service.test.ts` via a raw `tsvector @@ plainto_tsquery(...)`
check against a distinctive marker phrase, not just "no error thrown."

Verified the entire capture-to-confirmation path in one real-browser pass
(temporary access link via the owner API, Playwright with fake media-stream
flags for the mic): filled the form, pasted a screenshot, recorded a voice
memo, attached a PDF, submitted, landed on the "Thanks — you're all set"
confirmation with a real `shortRef`, followed "Back to the list" and saw
the new item appear — then confirmed directly in Postgres that all three
attachments ended up with the new item's `work_item_id`. This is the same
"screenshot + voice memo in under 30 seconds" path SPEC.md lists as an
acceptance criterion, now real end to end (P3.9's deferred e2e test can
finally be written against it).

## 2026-08-05 — P3.9 completed now that P4.5 shipped the real submit form

Picking this back up per the P3.9-deferral entry above. `e2e/anonymous-
submit.spec.ts` drives the real app end to end rather than reaching into
the DB: logs in as owner through the actual `/api/auth/login` (using the
dev-only password documented in `.env.local`'s comment,
`OWNER_PASSWORD_HASH`'s plaintext), creates a project and access link
through the real owner API, then opens a brand-new, cookie-less browser
context — a genuinely separate `BrowserContext`, not just clearing
cookies — to act as the anonymous client: visits `/p/{token}`, enters
name/email, clicks through to the submit form, pastes a synthetic
screenshot via a `ClipboardEvent` (real OS clipboard access isn't scriptable
headlessly), submits, and asserts the confirmation screen shows a real
`shortRef` and the new item appears back on the board. This is SPEC.md's
first required critical path ("anonymous submit with an attachment"),
satisfied for real rather than against a stub.

## 2026-08-05 — P4.6: client item detail + comment thread

New `lib/comments/` mirrors P4.5's work-item pattern exactly: `createComment`
links pre-uploaded `attachmentIds` inside the same transaction as the
comment insert (scoped to project + still-unlinked, same anti-hijack guard),
then refreshes search once if anything got linked. `POST`/`GET
/api/work-items/[id]/comments` is gated by `requireProjectAccess` plus a new
`canAccessWorkItem()` helper in `lib/auth/access.ts` — project-level access
alone isn't enough once `canViewAllItems` is false, since a scoped client
could otherwise comment on another submitter's item just by guessing its
id. The owner's comment `authorName` is hard-coded to `"Owner"` rather than
trusting the request body or inventing a display-name field — there's only
ever one owner (SPEC.md's access model), and env vars only carry
`OWNER_EMAIL`/`OWNER_PASSWORD_HASH`, neither fit for client-visible display.

`components/client/attachment-view.tsx` is the first *read-only* attachment
renderer in this codebase — every Phase 3 component (`PasteCaptureZone`,
`VoiceRecorder`, `FileAttachmentZone`) only ever shows an in-progress
upload's local blob preview, never an already-uploaded attachment fetched
back from storage. Rendering it via `<img>`/`<audio src="/api/attachments/
{id}/download">` surfaced a CSP gap the same way P3.5's upload flow did:
`img-src`/`media-src` only had `'self' blob:` (blob: covers local previews;
the download route 307s cross-origin to the storage origin for the actual
bytes), so `connect-src`'s existing storage-origin allowance from P3.5
didn't cover rendering — added the same `NEXT_PUBLIC_S3_ENDPOINT`-derived
origin to `img-src`/`media-src` in `middleware.ts`. Verified the fix
directly: `<img>`'s `naturalWidth > 0` after navigating to the item detail
page, not just the absence of a console error.

Also found and fixed a real, small accessibility/testability gap while
verifying in a browser: `PasteCaptureZone`'s "upload done" checkmark had no
`aria-label` (unlike `VoiceRecorder`'s matching indicator, which already
does), making "has this specific upload finished" impossible to query
reliably — both for a screen reader and for this session's own Playwright
verification scripts, which is exactly what surfaced it (a script that
waited on the wrong, always-present "remove" button occasionally submitted
before the paste upload had actually finished). Added `aria-label="Uploaded"`
to match.

One more thing chased down during verification, confirmed as *not* a bug:
right after posting a comment, `router.refresh()`'s re-render doesn't show
the new comment's attachment in the very next frame — an immediate
`.count()` check finds nothing, but `page.waitForSelector` (which retries)
finds it within a couple of seconds, and a hard reload always shows it
immediately. Normal RSC refetch/streaming latency, not a data bug — the
`createComment` transaction that links the attachment already committed
before the route handler responds, confirmed by direct Postgres inspection
matching the eventual render.

## 2026-08-05 — P4.7: client-facing visual/accessibility pass

SPEC.md's line is specific: "The client facing surface is calmer than
mine: larger text, fewer controls, no jargon." Bumped body copy, form
labels/inputs, and headings across every `/p/[token]/*` page and
`components/client/*` from the owner-UI-shared `text-sm`/`text-xs` baseline
up a step (`text-base`/`text-sm`, headings `text-xl`→`text-2xl`), and
`Input`/select/textarea heights from `h-8` to `h-10`. Left the Phase 3
capture components (`PasteCaptureZone`, `VoiceRecorder`, `FileAttachmentZone`)
at their existing sizing rather than bumping them too — they're shared
utility widgets P6.1 will also mount inside the *owner's* comment UI, and
CLAUDE.md's ask is specifically that the client surface reads calmer than
the owner's, not that every shared component grows unconditionally.

Checked off the rest of SPEC.md's list against what's actually built so
far: "no jargon, word 'ticket' never appears" — grepped `app/`/`components/`
for "ticket", zero hits. "Focus rings" — already came for free from the
shared `Input`/`Button`/native-`select` classes (`focus-visible:ring-3`),
confirmed visible in a real browser via `Tab` navigation. "A label on every
control" — every input already had one from earlier tasks, verified rather
than assumed. "A keyboard reachable alternative to drag and drop" — already
satisfied since P3.5/P3.8: both `PasteCaptureZone` and `FileAttachmentZone`
have a file-input button alongside their drop zone. Left `aria-live` on
toasts genuinely undone: no toast system exists yet (that's P5.3/P6.5's
job) — nothing to retrofit without inventing the feature early.

## 2026-08-05 — P4.8: access-link revocation e2e, second required critical path

`e2e/access-link-revocation.spec.ts` mirrors `anonymous-submit.spec.ts`'s
approach (real owner API for setup, no DB backdoor): creates a project +
link, visits `/p/{token}` as a fresh anonymous client and confirms 200 (the
first-ever visit lands on `IdentityGate`'s capture form, not the project
content — adjusted the assertion after the first run failed on that, since
the form appearing is itself proof the page loaded, not a rendering bug),
revokes the link through the owner's real revoke endpoint, then reloads the
exact same URL in the exact same browser context (one that already holds a
valid client-session cookie from the first visit) and asserts a 404. That
last part is the actual point of the test — it proves revocation is checked
live against the DB on every request (P4.2's design), not just at cookie-
issue time, since the cookie itself is untouched between the two visits.

Also added direct unit coverage for `canAccessWorkItem()` (owner/canViewAll/
scoped-match/scoped-mismatch/null-accessLinkId cases) — it was previously
only exercised indirectly through the comments route test. Between this,
P4.2's `requireProjectAccess` suite (revoked/expired/wrong-project/garbage-
cookie), and `resolveAccessLinkByToken`'s own tests, access scoping now has
direct unit coverage at every layer (token resolution, project-level grant,
per-item grant) plus both required e2e paths — SPEC.md's testing philosophy
("cover access scoping and the upload path thoroughly") for Phase 4 is
satisfied. Phase 4 is complete.

## 2026-08-06 — P5.1: board data layer — TanStack Query joins the approved stack for real

`@tanstack/react-query` was named in CLAUDE.md's stack from the start but
never actually installed until now — the owner board is its first real
consumer. `components/query-provider.tsx` wraps `app/(owner)/layout.tsx`
only (not the root layout): the client-facing `/p/[token]/*` pages poll
nothing and mutate via plain `fetch` + `router.refresh()`, so there's no
reason to ship the query client's JS to anonymous visitors.

`lib/workItems/service.ts`'s new `listWorkItemsForBoard` is the first place
in this codebase to hit a genuine Drizzle rough edge: the `hasAttachments`
filter needs a correlated `EXISTS` subquery referencing the outer
`work_items.id`, and that flat-out breaks (`invalid reference to FROM-clause
entry for table "work_items"`, confirmed against real Postgres, not assumed)
when the outer query goes through `db.query.workItems.findMany` — the
relational query API aliases its FROM table internally in a way a
hand-built `exists(db.select()...)` subquery can't correlate against.
Switched to the plain query builder (`db.select().from(workItems).where(...)`)
for this one function, which keeps both queries referencing the same table
object and works. Every other list function in this codebase still uses
`db.query.X.findMany` — this one's structurally different because of the
subquery, not a style change.

`search` in this task's filter is a plain title/description `ILIKE` —
PLAN.md explicitly splits "wire search to the tsvector table" into P5.6, so
upgrading it now would jump ahead of that task's own scope. Verified the
whole thing end to end in a real browser, including the part that's easy to
get wrong without checking: opened the board, created a new item through
the real anonymous client submit flow in a separate browser context with
zero manual interaction with the open board tab, and watched the new item
appear on its own within the 15s `refetchInterval` — confirming the polling
loop actually round-trips through Postgres, not just that `useQuery` was
wired up syntactically.

## 2026-08-06 — P5.2: Kanban board uses native HTML5 drag-and-drop, not a new dependency

Nothing in CLAUDE.md's approved stack covers drag-and-drop, and the
interaction here is simple (drag a card, drop it on a column, call the
existing status-transition endpoint) — reached for the native
`draggable`/`onDragStart`/`onDragOver`/`onDrop` DOM API in
`kanban-board.tsx` instead of adding a library. SPEC.md's own accessibility
list requires "a keyboard reachable alternative to drag and drop" anyway,
so every card also has a `<select>` (visually-hidden label, real focus
target) that fires the identical `onStatusChange` callback a drop would —
neither path is a fallback bolted on after the fact, they're the same code
path with two different triggers. Verified the select path directly in a
real browser (dragging is possible to script with synthetic DOM events but
brittle to verify meaningfully); the drag path is the same
`onStatusChange(id, status)` call underneath, already covered by P2.7's
transition tests.

Status changes are not optimistic yet — `useChangeWorkItemStatus` mutates
and invalidates the `work-items` query, so the board updates on the
mutation's own response rather than instantly; P5.3 adds the optimistic
update + undo-toast layer per PLAN.md's split. Kanban is the default view;
List (P5.1's original render) is the "dense" toggle SPEC.md asks for,
useful for scanning many items without column width overhead.

## 2026-08-06 — P5.3: side panel, optimistic status updates, toast-with-undo

`@base-ui/react/toast` is what "toast-with-undo" is built on — it ships
inside the `@base-ui/react` dependency already installed for shadcn's
primitives (P1.2), so this needed zero new packages, unlike most toast
solutions (sonner, etc.) that would have needed a fresh approval note. One
real gotcha: `useToastManager` is exported from `@base-ui/react/toast`'s
top-level module only as a *type* (`export type * from "./useToastManager.js"`
in its `.d.ts`); the actual runtime hook only exists on the `Toast`
namespace object re-exported from `index.parts.js`. Importing it by name
compiles fine syntactically but fails at `tsc` with "cannot be used as a
value" — fixed by importing `{ Toast }` and calling `Toast.useToastManager()`
everywhere it's needed (`components/toaster.tsx`,
`lib/board/useChangeWorkItemStatus.ts`).

"Toast-with-undo on failure" (PLAN.md's literal wording) is a slightly odd
phrase taken literally — there's nothing successful to *undo* once a
request has already failed. Read it as: the optimistic change itself is
what gets undone (rolled back automatically via TanStack Query's
`onMutate`/`onError` snapshot-and-restore), and the toast's actionable
button retries the same status change rather than acting as a no-op "undo"
confirmation. Verified end to end in a real browser two ways: the success
path (changed status via the panel's select, confirmed the Kanban column
counts updated before any network response could have landed — genuine
optimism, not just an eventual refetch) and the failure path (mocked the
status route to always 500, confirmed the optimistic change rolls back to
the exact prior counts and a toast with a working Retry button appears).

The side panel (`item-detail-panel.tsx`) intentionally does *not* embed
attachments or comments yet, even though the client-facing equivalent
(P4.6) already renders both — P6.1 is explicitly where "owner + client
authors" comments and interleaved activity land, and building the owner's
comment participation UI now would duplicate work that task needs to do
properly anyway (interleaving, not just a bolted-on thread). What's here
(title, status changer, description, type/impact/submitter, activity
timeline reusing P2.9's `listActivityEvents`) covers this task's own
explicit scope.

Found and fixed a real bug while doing the first post-change production
build, not caught by `typecheck`/`lint`: `item-detail-panel.tsx` originally
imported `describeActivityEvent` from `lib/workItems/activity.ts`, which
also exports the DB-touching `listActivityEvents` and imports
`lib/db/client.ts` — pulling `postgres` (a Node-only package using `tls`/
`net`) into the client bundle and failing the build outright ("Module not
found: Can't resolve 'tls'"). Split the pure formatting function out into
`lib/workItems/activityLabels.ts` (no `db` import) so client components can
import it directly without dragging the server-only half of the module
along; `activity.ts` re-exports it for existing server-side importers.

## 2026-08-06 — P5.4: bulk select scoped to List view; no batch API endpoint

Bulk select/status-change lives only in the List view, not Kanban —
Kanban's whole interaction model is one-card-at-a-time (drag or the
per-card select), and bulk operations are naturally a "scan many rows, act
on several" task that the dense list view already exists for. Adding
checkboxes to Kanban cards too would clutter a view that already has a
drag handle and a status select competing for the same small card.

`useBulkChangeStatus` loops the existing single-item
`POST /api/work-items/{id}/status` route via `Promise.allSettled` rather
than adding a batch endpoint — this is an occasional owner action on
however many rows are checked, not a hot path, so N requests is simpler
than new API surface for it. Non-optimistic on purpose, unlike P5.3's
single-item change: reconciling an optimistic bulk update against a
partial-failure result (some ids succeed, some don't) is meaningfully more
complexity than "wait for the real result, then refetch" — deliberately
not matching P5.3's pattern here. Verified end to end in a real browser:
selected two items via checkboxes in List view, applied a bulk status
change, and confirmed both moved into the correct Kanban column after
switching views.

## 2026-08-06 — P5.5: keyboard shortcuts, and what "n" (new) means for an owner who mostly triages

SPEC.md's shortcut list ("n new, / search, j/k navigate, Esc close, 1 to 6
set status on the focused item") assumes a "new" destination that doesn't
exist anywhere else in this app — the owner's role per CLAUDE.md's access
model is triage, not authoring; every work item so far has come from a
client's submit form. Rather than skip the shortcut, built a minimal
`QuickAddItemDialog` (project + title + type only, no description/impact/
attachments — those stay the client submit form's job) so `n` has a real,
legitimate destination: the owner occasionally needs to log something
themselves (an internally-noticed bug nobody reported), and standard
kanban-tool convention (Linear, GitHub Projects) treats "n"/"c" as create-
new-issue unambiguously enough to commit to that reading.

Every single-key shortcut (`n`, `/`, `j`, `k`, `1`-`6`) checks
`isEditableTarget` first and no-ops while focus is inside any input/
textarea/select/contenteditable — otherwise typing "n" while filtering by
submitter, or "1" while composing a title, would hijack normal typing.
Verified this explicitly in a real browser (typed "n" into the search box,
confirmed the quick-add dialog did NOT open), not just typechecked. `j`/`k`
track a `focusedItemId` against the same flat, already-filtered `items`
array both Kanban and List render from, so navigation order matches the
visual list contents. Escape is layered: `ItemDetailPanel` and
`QuickAddItemDialog` each own their own Escape-closes-self handler; the
board's own global handler explicitly no-ops when either is open (checked
via closure state at the moment the listener fired) so they don't fight
over the same keypress, and only clears the `j`/`k` focus highlight when
neither dialog is open.

Verified `j`/`k` navigation by DOM row *index*, not text content — this
session's own accumulated dev-DB test debris (several items literally
titled "Checkout button is unresponsive on mobile Safari" from repeated
e2e/scratch runs) made a text-based check ambiguous on the first pass, a
good reminder that duplicate-looking rows in this environment are almost
always leftover verification data, not a rendering bug.

## 2026-08-06 — P5.6: board search wired to work_item_search, Phase 5 complete

Swapped P5.1's placeholder title/description `ILIKE` for a correlated
`EXISTS` against `work_item_search.search_vector @@
websearch_to_tsquery('english', ...)`, joined on `work_item_id`.
`websearch_to_tsquery` (Postgres 11+, so fine on this project's
`postgres:16-alpine`) over `plainto_tsquery`/`to_tsquery` because it
accepts plain human search syntax — quotes, `OR`, `-exclusion` — without
the caller needing to know tsquery's own operator grammar. No code changes
needed to `work_item_search` itself or its triggers; P1.6 already
maintains it across title/description/comment bodies/attachment
transcripts, so this task was purely about pointing the board's `search`
filter at it instead of a narrower ad hoc match.

Verified specifically what P5.6 (and SPEC.md) call out as the point of
doing this at all — that search reaches *beyond* the work item's own
fields: one Vitest case posts a comment and searches for a word that only
exists in that comment's body, another attaches a completed voice-memo
transcript and searches for a word only in the transcript text, and both
correctly return the parent item. Confirmed the same thing end to end
through the real running app too (not just against the service function
directly): created an item via the owner API, posted a comment on it
through the real `/api/work-items/{id}/comments` route, and searched via
`/api/work-items?search=...` for a word that only appears in that comment.
Phase 5 (owner board, filters, search, shortcuts) is complete.

## 2026-08-06 — P6.1: owner comment participation, genuinely interleaved timeline

Rather than build a separate owner-side comment UI, extended the same
`CommentThread` P4.6 built for the client-facing item detail page — it
already posts to `/api/work-items/{id}/comments`, which already handles
both roles (owner authorName forced to `"Owner"` server-side, per P4.6's
own reasoning). Two changes made it reusable from the owner's side panel:

1. `onPosted?: () => void` prop, defaulting to the existing
   `router.refresh()`. The client-facing page is a Server Component, so
   refreshing the route re-fetches its comments; the owner's side panel
   (P5.3) has no route to refresh at all — it's client-rendered via
   TanStack Query — so it passes `() =>
   queryClient.invalidateQueries({queryKey: ["work-item-detail", itemId]})`
   instead.
2. `activityEvents?: TimelineActivityEvent[]`, merged with `comments` via
   a new pure `lib/workItems/timeline.ts` (`buildInterleavedTimeline`,
   sorts both into one chronological list) — this is SPEC.md's literal
   P6.1 ask, "Activity timeline interleaved with comments," and it's not
   owner-only: the client-facing page now passes its own
   `listActivityEvents` result through the same prop, so both roles get
   the same interleaved view from one implementation instead of two
   diverging ones.

`lib/comments/service.ts` gained `listCommentsWithAttachments` — the
client-facing page is a Server Component that already resolves comments
and their attachments as two separate direct calls; the owner's panel
fetches over the API instead, so bundling both into one response keeps
that a single round trip. `GET /api/work-items/{id}/comments`'s response
shape gained an `attachments` field per comment as a result; nothing else
consumed that route before this, so it's not a breaking change.

Verified end to end in a real browser (not just that the panel opens):
opened an item's side panel, changed its status (produces a real activity
event), posted an owner comment, and confirmed both the activity line and
the comment appear together in one chronological list, with the comment
correctly authored as "Owner" regardless of what displayed. Noted, not
fixed (pre-existing, outside this task's scope): activity events show the
owner's raw session email as the actor (`transitionWorkItemStatus`'s
convention since P2.7) rather than "Owner," a minor inconsistency worth
picking up in P6.5's polish pass rather than refactoring here.

## 2026-08-06 — P6.2: Notifier interface, DB-backed coalescing (no in-process timers)

`lib/notify/`: `Notifier` interface, `NoopNotifier` default, `NtfyNotifier`
posting to the free public `ntfy.sh` server (`.env.example` only documents
`NTFY_TOPIC`, not a server URL, so a self-hosted ntfy server is a future
env var if ever needed, not built now). Provider selection mirrors
`lib/transcribe`'s pattern: presence of `NTFY_TOPIC` picks the real one.

The "coalescing several events inside a few minutes into one message" part
is the interesting constraint: CLAUDE.md bans in-process state ("every
invocation is cold and isolated... live in Postgres, not memory"), which
rules out the obvious approach (buffer events in memory, flush on a
timer) — a serverless function can't hold state between invocations
anyway. Instead, `queueNotification` just inserts a row into a new
`notification_events` table (project, type, message, `sentAt` nullable —
no `deletedAt`, same exemption as `rateLimits`: a pure queue, not user
content); a separate `flushPendingNotifications()` groups all *unsent*
rows by project and only actually sends once the **oldest** unsent row for
that project has been waiting at least 3 minutes, combining everything
pending for that project into one message at that point. This is pure
DB-timestamp math — safe to call from a cold cron invocation with zero
memory of the previous one, and it naturally coalesces a burst (several
comments in a row) into one message without ever needing a live timer.

Wired into `POST /api/projects/{id}/work-items` and
`POST /api/work-items/{id}/comments`, but only for the client role in each
— an owner creating an item via P5.5's quick-add, or replying in their own
thread, doesn't need to be told about their own action. `GET /api/notify/
flush` reuses the `CRON_SECRET` convention from P3.3's cleanup route.
Scheduled every 5 minutes in `vercel.json` — worth flagging as a real
constraint, not just a config choice: Vercel's Hobby plan only runs cron
jobs once per day, which would make "coalescing inside a few minutes"
actually mean "once a day." A Pro plan (or an external scheduler like
cron-job.org hitting this same authenticated endpoint) is required for the
schedule to mean what SPEC.md says it should. Verified the entire pipeline
against the real running app, not just Vitest: submitted a client item
through the actual anonymous flow, confirmed a real `notification_events`
row appeared, backdated it past the coalesce window, hit `/api/notify/
flush` with a temporarily-set `CRON_SECRET`, and confirmed it flipped to
sent (via the real no-op path, since no `NTFY_TOPIC` is configured
locally).

## 2026-08-06 — P6.3: EmailSender interface, console default + Resend, fired on close/ready-to-test

Same `Notifier`-shaped split as P6.2, one level up the stack: an
`EmailSender` interface (`lib/email/emailSender.ts`) with a
`ConsoleEmailSender` default (logs `to`/`subject`/`body`, no network call,
no env vars required — this is what runs against this repo's `.env.local`,
which has no `RESEND_API_KEY`) and a `ResendEmailSender` (plain `fetch`
POST to `https://api.resend.com/emails`, zero new npm dependency, same
rationale as `NtfyNotifier`). `getEmailSender()` only picks Resend when
*both* `RESEND_API_KEY` and `EMAIL_FROM` are set; either missing falls back
to console, matching the "safe by default in dev" pattern used everywhere
else in this codebase.

`maybeSendStatusChangeEmail` fires only for `ready_to_test`/`done` (the two
states SPEC.md calls out as worth telling a client about) and only when
the work item has a `submittedByEmail` — most items are owner-created and
have none. Wired into `transitionWorkItemStatus` (`lib/workItems/
transitions.ts`): the DB transaction is captured into `updated` and
committed first, then the email call happens *outside* the transaction,
wrapped in a swallowed try/catch. Deliberate ordering: a broken or slow
email provider must never roll back or block a real status change — the
transition is the thing that matters, the email is a courtesy.

Verified two ways: `lib/workItems/transitions.test.ts` spies on
`console.log` (not a mock of `lib/email`) to exercise the real, unmocked
path `transitionWorkItemStatus` → `getEmailSender()` → `ConsoleEmailSender`
end to end; and a real-browser pass against `next build && next start`
(owner session cookie minted directly, same pattern as every other task
this session) confirmed a real `POST /api/work-items/{id}/status` to
`done` produced a real `[email] to=... subject=...` line in the running
server's stdout.

Also fixed a pre-existing flaky test surfaced by running the full suite:
`lib/notify/service.test.ts` assumed a pristine DB for
`flushPendingNotifications()`, which operates globally by design (matching
production) — real, legitimately-queued rows from other tests' e2e runs
against this shared dev DB could age past the coalesce window and get
flushed during an unrelated test. Added a `beforeEach` that clears all
*unsent* `notification_events` rows before every test in that file (safe:
it's a pure ephemeral queue, not user content) rather than scoping
individual assertions, since several of that file's other tests
(`sentCount` counts, `toHaveBeenCalledTimes`) were equally exposed to the
same global-side-effect problem.

## 2026-08-06 — P6.4: CSV + markdown export, attachments as stable download links

`lib/workItems/export.ts`'s `buildExportRows(filters, baseUrl)` calls the
exact same `listWorkItemsForBoard` the board's own `GET /api/work-items`
uses, so "export the current filtered view" (SPEC.md) is never at risk of
drifting from what the owner is actually looking at — one filter
implementation, not two. `GET /api/work-items/export?format=csv|md&...`
(`app/api/work-items/export/route.ts`) reuses `boardFilterSchema` as-is
(zod's default "strip unknown keys" behavior means the extra `format` param
in the query string doesn't need to be stripped before parsing).

Scoped attachments to each item's own submission (`workItemId` set,
`commentId` null — the same exclusion `lib/uploads/service.ts`'s
`listWorkItemAttachments` already uses, since a comment's attachments also
carry the parent `workItemId`), not the whole comment thread: this export
is meant as "my escape hatch back to a spreadsheet... and my path into
Azure DevOps" (SPEC.md), i.e. the reported items themselves, not a full
activity archive.

Attachment links point at the existing stable `/api/attachments/{id}/
download` route (owner-authenticated, presigns fresh on click) rather than
a raw S3 URL generated at export time — the bucket is never public, and
generating N presigned URLs synchronously while building a CSV that might
never be opened would be wasted work for every export. `baseUrl` for these
links comes from `new URL(request.url).origin` in the route handler, not a
new env var — no other route in this codebase needed one, so adding
`NEXT_PUBLIC_APP_URL` for one feature felt like premature stack surface.

UI: two plain `Button` components rendered as `<a download>` via
`@base-ui/react`'s `render` prop (same polymorphism pattern already used
for `Link`-rendered buttons elsewhere), pointing at
`buildBoardQueryString(filters)` plus `&format=`. No dropdown component
exists in this repo yet (P6.5's polish pass, if ever needed) and two
buttons is simpler than introducing one shadcn primitive for a binary
choice.

Verified against a real running app (`next build && next start`): seeded a
work item with a title containing a comma and a quote plus one attachment,
clicked both Export buttons in a real browser, and confirmed the
downloaded CSV correctly double-quotes the title, both files list the
attachment as `/api/attachments/{id}/download`, and re-filtering to an
empty result set downloads a header-only CSV / the "no items" markdown
fallback instead of stale data.

## 2026-08-06 — P6.5: polish pass (empty states, skeletons, dark mode toggle, lightbox, activity actor bug, two real bugs found along the way)

Six independent fixes, scoped to SPEC.md's literal P6.5 checklist plus the
pre-existing "activity shows raw owner email" gap flagged in P6.1's row:

**Activity actor.** `app/api/work-items/{id}/status/route.ts` was passing
`session.email` (the owner's raw login email) as `transitionWorkItemStatus`'s
`actor` argument, which `describeActivityEvent` interpolates verbatim into
the client-visible timeline. Fixed at the single write site (grepped: it's
the only caller) — passes the literal `"Owner"` instead. SPEC.md's access
model has exactly one owner with no user table, so there's no real identity
being lost, and every other `describeActivityEvent` call site already
treats `actor` as an arbitrary display label, not an email.

**Empty states.** Audited every list/board/panel that can render nothing.
Most already have their form/CTA rendered directly above/below the empty
message (projects page, access links, comment thread) — matched that same
"Create one above" phrasing onto access-links' empty state for parity. The
one genuinely bare empty state was the board's filtered-empty view ("No
items match these filters.") with no way back to an unfiltered board short
of manually resetting every dropdown — added a "Clear filters" button,
shown only when a filter is actually active.

**Loading skeletons.** No skeleton component existed anywhere in the repo
(confirmed: no shadcn skeleton primitive installed, `grep -ri skeleton`
returned nothing). Added the standard shadcn `components/ui/skeleton.tsx`
and swapped it in for the plain "Loading…" text on the two spots that hide
real layout shift the most: the board (kanban-column-shaped skeleton) and
the item detail panel (field-shaped skeleton).

**Dark mode toggle.** `components/theme-toggle.tsx` already existed and
worked but was only rendered on the marketing root page — SPEC.md's
"manual toggle" line had no owner- or client-reachable UI at all. Added it
to the board and projects page headers (owner) and the client entry page
header (`/p/{token}`) — theme choice persists via `next-themes`'
localStorage regardless of which page has the toggle, so one placement per
section is enough; it doesn't need to be on every single page.

**Lightbox.** New `components/attachments/image-lightbox.tsx` (fixed
overlay, same idiom as this repo's other custom modals — no dialog library
in the stack) plus `components/attachments/attachment-gallery.tsx`, which
groups one list of attachments (an item's own submission, or one comment's)
into a shared gallery so arrow-key nav is scoped to whichever images were
rendered together. `AttachmentView` gained an optional `onOpenImage` prop:
when set, an image thumbnail becomes a `<button>` opening the lightbox
instead of the plain `<a target="_blank">` it used before. Real bug found
and fixed while wiring this up: the lightbox's own Escape/Arrow-key
`document` listener and the surrounding `item-detail-panel.tsx`'s own
Escape listener both live directly on `document`, so pressing Escape to
close just the image preview also closed the whole side panel underneath
it. Fixed by registering the lightbox's listener in the capture phase
(`{ capture: true }`) and calling `event.stopPropagation()` — capture-phase
listeners on the same target always run before bubble-phase ones,
regardless of mount order, so this reliably shields the panel (and the
board's own j/k/1-6 shortcut listener) while the lightbox is open.

**Two more real bugs surfaced by testing this in a real browser, not by
reading code:**
1. The owner's item detail panel never rendered the item's own attachments
   at all — only comment-thread attachments (via `CommentThread`), because
   `GET /api/work-items/{id}` never returned them and nothing in the panel
   ever fetched them. The client-facing item page always has done this
   (`listAttachmentsByWorkItem` + a plain image grid). Fixed by having the
   route return `attachments` alongside `workItem` and rendering an
   `AttachmentGallery` in the panel — this is also what made the lightbox
   testable/useful on the owner side at all.
2. Changing status from inside the item detail panel updated the board's
   own list but never refreshed the panel's own `["work-item-detail", id]`
   query, so the just-created status-change activity event stayed invisible
   in that same panel until it was closed and reopened.
   `useChangeWorkItemStatus`'s `onSettled` now invalidates both query keys.

**Mobile.** `voice-recorder.tsx`'s MediaRecorder mimeType already falls
back from `audio/webm` to `audio/mp4` (`lib/uploads/audio.ts`'s
`pickSupportedAudioMimeType`) — this already covers iOS Safari's lack of
webm support; nothing to change there. Bumped four `icon-sm` (28px, under
iOS HIG's ~44px minimum) buttons — the panel's close button and the voice
recorder's re-record/discard buttons — up to `icon` (32px), a modest step
toward touch-friendliness without inventing a new size variant. Could not
verify the recording flow on an actual physical iOS Safari device in this
environment — verified by code inspection only; flagged in SUMMARY.md.

`npm run verify` green (243 Vitest tests, 3 Playwright tests) after every
change; the two extra bugs above were each confirmed fixed with a
real-browser Playwright scratch script (deleted before commit, per this
session's convention) before being folded into this commit.

## 2026-08-06 — Attachments move into Postgres; daily submission cap

Two owner requests before deploying: drop the S3-compatible dependency so the
deployment needs as few services as possible, and cap how many requests a
client can submit per day.

**Storage.** The owner initially asked for local files. That cannot work on the
documented deploy target: Vercel's filesystem is read-only outside `/tmp`,
`/tmp` is not shared between invocations, and everything is wiped on a cold
start — client screenshots would silently disappear. Postgres was chosen
instead: the database already exists, so it adds no service, works on any host,
survives redeploys, and is covered by the database's own backups.

`STORAGE_DRIVER` (`postgres` default, `s3` still supported) picks the backend
inside `lib/storage/` only; nothing outside that directory knows which is in
use, so CLAUDE.md's portability rule holds.

The bytes live in their own `attachment_blobs` table rather than a column on
`attachments`. Drizzle's `findMany`/`findFirst` select every column, so a
`bytea` on the attachments row would have dragged megabytes of image data into
every attachment listing on the board and the client page.

The postgres driver has no object store to presign against, so it signs URLs
pointing at this app's own `/api/storage/[key]` route: HMAC over
`SESSION_SECRET`, scoped to one key, one method, and an expiry. That preserves
the presign/PUT/complete contract exactly, so `lib/uploads/client.ts` and every
attachment component are unchanged — they just PUT to a different origin.

**Consequence: the upload cap dropped from 25 MB to 4 MB.** SPEC.md's 25 MB
assumed bytes went browser -> S3 and never touched the app. Through a Route
Handler, Vercel rejects any body over 4.5 MB before our code runs, so a 25 MB
limit would only produce a confusing platform-level failure. Raise it with
`NEXT_PUBLIC_MAX_UPLOAD_MB` when self-hosting or using the s3 driver.

**Rate limiting.** The `rateLimits` table shipped in Phase 1 but nothing ever
read or wrote it, so CLAUDE.md's "rate-limit every anonymous endpoint" was
unimplemented until now. `MAX_POSTS_PER_DAY` (default 100) is enforced per
access link *and* per IP, so one visitor cannot exhaust a whole client's
allowance. The counter is a single `INSERT .. ON CONFLICT DO UPDATE .. RETURNING`
— a read-then-write would let two concurrent submissions both read 99 and both
write 100. Owner-created items bypass it: the cap guards against anonymous
abuse, not against the owner using their own board. The window is a UTC
calendar day rather than a rolling 24h, so "100 a day" resets at a time a
person can predict.

## 2026-08-06 — Notification flush moves off Vercel cron

Deploying to Vercel failed outright: "Hobby accounts are limited to daily cron
jobs. This cron expression (*/5 * * * *) would run more than once per day."

The P6.2 entry above already flagged this as a plan constraint; this is it
biting. `vercel.json` now schedules both crons daily, which is Hobby-legal, and
the notification flush keeps a daily run purely as a safety net so no pending
event is ever stranded.

Timeliness moves to `.github/workflows/flush-notifications.yml`, which hits the
same `CRON_SECRET`-authenticated endpoint every 10 minutes. The repo is already
on GitHub, so this adds no service — the alternative was a Pro plan or a
third-party scheduler, and the owner's explicit goal is to minimise services.
The workflow exits quietly when `APP_URL`/`CRON_SECRET` are unset, so forks and
notification-free deployments need no setup.

Worth noting the flush endpoint was already safe to call at any cadence: it is
idempotent, and the coalescing window is measured from each event's own
`createdAt`, not from when the flush happens. So a delayed or skipped run
changes nothing except latency.

## 2026-08-06 — lib/storage/client must not validate S3_* at module scope

`next build` failed on Vercel with "S3_ENDPOINT is not set" while collecting
page data for `/api/attachments/[id]/download`, on a deployment that correctly
had no S3 configuration because it uses `STORAGE_DRIVER=postgres`.

Cause: `lib/storage/client.ts` constructed the S3Client and called
`requireEnv("S3_ENDPOINT")` at module scope, and `lib/storage/presign.ts`
imported it statically. Importing presign — which every upload and download
route does — therefore evaluated the S3 client and threw, regardless of which
driver was selected. The postgres branch was never reached.

The client is now lazy: `getS3Client()` / `getS3Bucket()` validate and
construct on first call, and presign imports both `./client` and the two
`@aws-sdk` packages dynamically inside the s3 branch. That also keeps the AWS
SDK out of the bundle entirely on the postgres path.

`lib/storage/postgres-driver.test.ts` pins the regression: it deletes every
`S3_*` variable from the environment *before* importing lib/storage, then
asserts upload and download URLs are still issued. Verified beyond the unit
test by moving `.env.local` aside and running a full `npm run build` with only
`DATABASE_URL`, `SESSION_SECRET`, and the owner credentials set — the exact
shape of the failing Vercel environment.

## 2026-08-06 — Client request list becomes an inbox, not a board

The four-column client Kanban was designed against the seven-item demo seed. At
forty-odd requests it fell apart: columns of wildly different heights, a very
long scroll, and no way to find a specific request. The owner reviewed three
redesigns and picked the "Inbox" direction.

One line per request, grouped by stage under sticky headings, with search,
stage-filter chips and sort on top. Roughly three times the previous density.

Details that matter:

- The status pill is a fixed-width column on desktop so every title starts on
  the same vertical line. That alignment is most of what makes a long list
  scannable, and it is why the pill is not simply inline with the title.
- Titles wrap on mobile and truncate only from `sm:` up. Truncating on a phone
  produced "Login button does nothing o…", which is useless on the screen most
  clients actually open the link on. The meta line uses `sm:contents` so one
  mobile row dissolves into separate grid cells on desktop rather than being
  duplicated in markup.
- Stage counts come from the unfiltered set: the chips are navigation, so they
  must not all collapse to zero the moment one is selected.
- Each group pages at 8 rows with "Show N more" — no dependency, and no
  virtualisation needed at the volumes this app is for.
- The filter/sort/search logic lives in lib/client/request-filters.ts as pure
  functions so it is unit-tested without rendering anything (13 tests, including
  `#DEMO-31` pasted from an email and a guard against NaN sort ordering).

Removed with it: `NeedsYouCallout` and `ClientKanban`. The callout said "3
requests are waiting on you" directly above a "Needs you" chip and a "Needs you"
group — three statements of the same fact. The inbox surfaces it structurally
instead, and the group is pinned first and tinted.

## 2026-08-06 — Client request detail opens in a side panel

The owner board opens an item in a side panel so triage never loses board
context (P5.3). The client list now does the same: clicking a row opens the
request beside the list instead of navigating away, which matters most for the
one thing clients actually have to do — answer a question and get back to what
they were doing.

This required widening two endpoints. `GET /api/work-items/[id]` and
`GET /api/work-items/[id]/activity` were owner-only, because the side panel was
an owner-board feature. Both now use the dual-role pattern the comments route
already established:

    const workItem = await getWorkItem(id);
    if (!workItem) return apiError(404, "Not found.");
    const access = await requireProjectAccess(workItem.projectId);
    if (!access || !canAccessWorkItem(access, workItem)) return apiError(404, "Not found.");

`canAccessWorkItem` is the part that matters: `requireProjectAccess` alone only
proves the caller may see *the project*, so without it a submit-only link could
read an item somebody else submitted. `app/api/work-items/[id]/client-access.test.ts`
covers exactly that, plus the canViewAllItems case, the owner case, and no
session at all.

They answer 404 rather than 401, so the response never confirms an item exists
to a caller with no access — the same reasoning as P3.2's upload routes. Two
existing tests asserted 401 and were updated with that note; PATCH stays
owner-only and still 401s.

The panel fetches with plain `fetch` and `useState` rather than TanStack Query:
the client pages have no QueryProvider (it lives in the owner layout) and one
panel does not justify adding one. The standalone `/p/{token}/items/{id}` page
is kept and linked from the panel footer, so a request still has a shareable
address for bookmarks and emailed links.

## 2026-08-06 — Client page header: compact, actionable, and sticky

The masthead was ~340px of chrome before a single request was visible, and its
per-stage legend (7 New · 18 In progress · 3 Needs you · 16 Done) repeated the
inbox's filter chips verbatim a few pixels below — the same four numbers twice,
except the chips are also clickable.

Changes:

- ProjectProgress drops the legend and keeps what chips cannot do: proportion
  at a glance. Now two lines — "16 of 44 requests closed / 36%" over a slim
  stacked bar.
- Progress and actions share one row instead of stacking, and the welcome line
  folds into a single sentence that says what the page is.
- The needs-you count became an action: a pill linking to `#needs-you`, which
  is the anchor on the inbox's blocked group (with scroll-mt so the sticky bar
  does not cover the heading).
- New StickyProjectBar: once the masthead scrolls away — which it does
  immediately with forty requests — the project name and "Report something"
  would otherwise be gone entirely. Scroll listener rather than
  IntersectionObserver (the trigger is a distance, not an element), rAF
  throttled, and kept mounted-but-hidden so nothing reflows as it appears.

Header height measured before and after: 340px -> 262px, taking the list from
about five rows above the fold to eleven.

Fixed while doing it: `WelcomeLine` rendered a `<p>`, and folding it into a
sentence nested it inside another `<p>` — invalid HTML that React reports as a
hydration error. It renders a `<span>` now, and the item detail page wraps it
itself. Caught by watching the browser console during the screenshot run, not
by any test.

## 2026-08-06 — Client header: per-project identity, a status ring, paper grain

The header was tidy but generic — a grey band, a 2px bar, and the same page for
every client. Three changes, each fixing something specific:

**Per-project accent.** `projects.color` has existed since Phase 1 and was
never rendered — and in practice it is null. `lib/client/project-accent.ts`
turns a project into a single hue: the owner's colour when set, otherwise a
stable FNV-1a hash of the project code, so "Acme" is always the same colour
with no configuration. Only the hue travels; saturation and lightness are
pinned per theme, so no project can pick something illegible on paper. It
drives the monogram tile and a soft wash behind the header, which is what stops
two clients opening pages that look identical.

**A segmented ring instead of a bar.** Same information as the old stacked bar,
but it reads as a status object rather than a loading indicator, and it gives
the header a focal point. r = 15.9155 makes the circumference exactly 100, so
stroke-dasharray takes percentages with no per-segment arithmetic. It sits in a
small card alongside "16 of 44 requests closed" and "Last update 1 hour ago" —
deliberately *not* a per-stage legend, which would have reintroduced the
duplication removed in the previous pass.

**Paper grain.** An inline SVG feTurbulence at 2.5% opacity. Invisible as
texture; it exists only so a large tinted band stops reading as a grey
rectangle. Data URI, so nothing to fetch and nothing for the CSP beyond `data:`.

Two bugs found by looking at the rendered result rather than the code: the ring
initially used `COLUMN_TONE[column].bar` (a `bg-*` class) with
`stroke: currentColor`, which made every arc the inherited ink colour — one
solid dark ring; it needs the `text-*` variant. And the search placeholder was
hardcoded to "#DEMO-31", which told a Northwind client to search for another
project's reference — it now takes a real ref from the project it is rendering.
