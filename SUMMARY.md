# SUMMARY.md — TaskDrop

Unattended, multi-session overnight build. All 7 phases (51 tasks) are
`done` in `PROGRESS.md`; nothing is `blocked`. `npm run verify` is green
from a clean checkout as of the final commit. This document is what SPEC.md
asks for at the finish line: what was built, what was skipped, what needs
review, what's next, and which acceptance criteria could not be verified.

## What was built

The full MVP in `SPEC.md`:

- **Owner**: env-var single-admin login (bcrypt + `jose` JWT cookie), project
  CRUD, revocable/expirable labeled share links with `canViewAllItems`, a
  Kanban board (drag-and-drop plus a keyboard-reachable "Move to" select
  alternative) with a dense list toggle, filters (project/type/status/impact/
  submitter/has-attachments/full-text search over title+description+comments
  +transcripts), bulk status select, keyboard shortcuts (`n`/`/`/`j`/`k`/
  `Esc`/`1`-`6`), a side-panel item detail (no route change), CSV/markdown
  export of the current filtered view with attachments as links.
- **Client**: `/p/{token}` with no account — one-time name/email capture,
  a short submit form (title/description/type/impact/attachments only),
  threaded comments, an interleaved activity+comment timeline, a visually
  distinct `needs_info` state, calmer/larger UI with "request" never
  "ticket."
- **Capture**: clipboard paste (primary path) + drag-drop + file input +
  camera capture on mobile for images; in-browser voice memos (live timer,
  level meter, re-record/discard, iOS Safari `audio/webm`→`audio/mp4`
  mimeType fallback checked at runtime); two-phase presigned uploads
  (bytes never touch a Route Handler); private storage served through
  fresh per-request presigned GETs; a daily cleanup route for stale
  `pending` uploads.
- **Transcription**: `TranscriptionProvider` interface, no-op default
  (fails cleanly, marks `transcriptStatus="failed"`, no crash), triggered
  by its own route after upload completes, never awaited inline.
- **Notifications/email**: `Notifier` interface (ntfy + no-op) with
  DB-timestamp-based coalescing (no in-process timers), `EmailSender`
  interface (console + Resend) fired on `ready_to_test`/`done`.
- **Cross-cutting**: `requireProjectAccess()` as the single access-scoping
  choke point, Postgres-backed rate limiting, a strict CSP with per-request
  nonces, sanitized markdown rendering, structured JSON errors, light/dark
  mode following system preference with a manual toggle, loading skeletons,
  actionable empty states, a keyboard-navigable image lightbox, and a
  toast-with-retry pattern on optimistic status-change failures.
- **Testing**: 243 Vitest tests (validation, status transitions, `shortRef`
  generation, access scoping, the upload pipeline — the areas SPEC.md asked
  to cover thoroughly) plus the two required Playwright paths (anonymous
  submit with a pasted attachment; access-link revocation → 404), all
  against a real local Postgres/MinIO, not mocks.

Full task-by-task detail with commit shas is in `PROGRESS.md`; every
non-obvious decision (and why) is in `docs/decisions.md` (60+ entries).

## What was skipped, and why

Nothing in SPEC.md's MVP list was skipped. What's intentionally absent:

- **Real transcription and email/push providers.** Only no-op/console
  implementations ship. SPEC.md is explicit that anything requiring an
  API key, account, or paid service is out of scope for this build —
  "implement the interface, ship the no-op provider, and note it." Adding
  a real one (Whisper/Deepgram, Resend, ntfy topic) is a config change plus
  one new file behind the existing interface — documented in `README.md`'s
  "Swapping providers" section.
- Everything in SPEC.md's explicit "out of scope for v1" list (sprints,
  story points, time tracking, subtasks, custom fields, multiple assignees,
  SSO, i18n, websockets, etc.) — not built, per the simplicity mandate.
- The old `/work-items/{id}` full-page item-detail route (from before P5.3
  introduced the side panel) is still in the codebase but unreferenced by
  any link — dead code, not a missing feature, low-risk to delete in a
  follow-up pass. Left it rather than deleting speculatively during an
  unattended run.

## What needs your review

- **Bcrypt owner credentials**: `.env.local`'s `OWNER_PASSWORD_HASH` is the
  dev-only hash for `changeme123` (documented inline, used by both e2e
  specs). Generate a real hash before any non-local deployment.
- **Vercel Hobby-plan cron caveat** (flagged in `docs/decisions.md` and
  `README.md`): the Hobby plan only runs cron jobs once daily, which turns
  the notification "coalesce within a few minutes" behavior into
  effectively "once a day." A Pro plan or an external scheduler hitting
  the same `CRON_SECRET`-gated route is needed for the 5-minute schedule
  in `vercel.json` to mean what it says.
- **Two real bugs found and fixed during P6.5's polish pass** (details in
  that section of `docs/decisions.md`), worth a second look since they
  weren't part of any original task's acceptance criteria: the owner's item
  panel wasn't rendering the item's own attachments at all before this
  build's second-to-last commit, and changing status from inside that panel
  wasn't refreshing its own activity timeline. Both are fixed and covered
  by a real-browser verification pass, but they're the kind of thing worth
  double-checking by hand.
- **Dark mode has thin `dark:` variant coverage** (4 files) because almost
  everything else already rides shadcn's semantic color tokens, which flip
  automatically — this should be correct, but a full-app visual pass in
  actual dark mode (not just the toggle-flips-a-class check this build ran)
  is worth doing once, since no automated test asserts *visual* contrast.

## What I would do next

1. Delete the dead `/work-items/{id}` route noted above.
2. Real transcription provider (Whisper via a hosted API, or a
   self-hosted option) — this is the single highest-leverage feature not
   yet real, since SPEC.md's whole pitch for it is "I do not want to listen
   to voice notes in order to triage."
3. A short manual pass on an actual physical iOS device for the voice
   recording flow (see the acceptance-criteria note below on why this
   couldn't be done here) and a general one-time visual dark-mode check.

## Acceptance criteria — verified by actually running them

Every SPEC.md acceptance criterion was checked against a real running app
(`next build && next start`), not by reading code, using real Playwright
browser sessions and real HTTP requests through the actual API — every
scratch verification script was deleted before its corresponding commit,
per this build's own convention.

1. **Create a project, generate a share link, open it in a private window
   with no login** — verified (also covered by both required Playwright
   specs, which each create a project/link through the real owner API and
   open it from a fresh, cookie-less browser context).
2. **Anonymous client submits with a pasted screenshot and a ~30-second
   voice memo, on desktop and on a phone** — verified: a real browser
   session (Chromium launched with fake media-device flags for the voice
   memo) pasted a screenshot, recorded and uploaded a voice memo, and
   submitted successfully in ~2 seconds of actual interaction time on both
   a desktop viewport and an iPhone 13 emulated viewport.
3. **A 20 MB attachment uploads successfully** — verified: presigned a
   20 MB file, `PUT` the real bytes directly to local MinIO, and confirmed
   `/api/uploads/complete` succeeded — no bytes passed through a Route
   Handler.
4. **Transcript appears once a provider is configured; app behaves
   normally when none is** — the "behaves normally with none configured"
   half is verified: calling the real transcribe route against a real
   uploaded voice memo with no provider configured returns 200 and marks
   `transcriptStatus: "failed"` cleanly, no crash. The "appears once
   configured" half **could not be verified end-to-end**, because it
   requires a real transcription API key/account, which SPEC.md itself
   places out of scope for this build. Verified instead by code inspection:
   the interface, route, and status-column wiring are all in place and
   exercised by the no-op path; a real provider only needs a new file
   implementing `TranscriptionProvider`.
5. **A status change on the board appears on the client's next request and
   is recorded in the activity timeline** — verified: changed status via
   the real owner API, then loaded the client's item page in a fresh
   browser context and confirmed both the updated status label and the
   "Owner changed status from new to in_progress" activity line.
6. **Revoking a share link makes the client URL 404 on the next request**
   — verified (required Playwright spec, `e2e/access-link-revocation.spec.ts`).
7. **The whole app runs locally with `docker compose up` plus `npm run
   dev`, with no cloud account of any kind** — verified continuously
   throughout this entire build (every task's manual verification pass ran
   against the local `docker-compose.yml` Postgres/MinIO with zero cloud
   credentials anywhere in `.env.local`).
8. **Changing `DATABASE_URL` and the storage environment variables moves
   the app to a different provider with no code changes** — verified for
   real, not just by code inspection: stood up a second, completely
   separate local Postgres and MinIO pair on different ports, pointed
   `.env.local` at them (env vars only), ran `npm run db:migrate` against
   the new database, rebuilt, and confirmed login, project creation, a
   real presigned upload, and a real download redirect all worked against
   the alternate providers — then reverted `.env.local` back to the
   original and confirmed `npm run verify` was still green. (A real cloud
   provider like R2 or Neon was not used, since standing one up would
   require a new account/credit card, which SPEC.md places out of scope —
   the swap mechanism itself is identical either way, since the app only
   ever reads `DATABASE_URL`/`S3_*`.)
