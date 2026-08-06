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
