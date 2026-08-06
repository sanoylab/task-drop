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
