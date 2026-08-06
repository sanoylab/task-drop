# Claude Code build prompt: TaskDrop (Next.js / Vercel / Postgres)

> Copy everything below the line into Claude Code as your opening message.
> Rename `TaskDrop` before you paste. Do not paste your database connection string
> into the chat: put it in `.env.local` and tell Claude Code to read it from there.

---

## Project

Build **TaskDrop**, a lightweight feedback and task tracker that a solo engineer shares directly with non technical clients. It replaces the spreadsheet I currently use to collect bug reports and change requests from client users.

The whole point is low friction capture. A client should be able to report an issue in under 30 seconds, with a pasted screenshot and a voice note, without creating an account. I should be able to triage everything on one board and keep the client informed without email threads.

Simplicity is a hard requirement. If a feature is not in the MVP list below, do not build it.

## Stack

- Next.js 15, App Router, TypeScript, React Server Components for reads and Route Handlers for writes
- Tailwind CSS v4, shadcn/ui, lucide-react
- TanStack Query for client side data that needs polling or optimistic updates
- Drizzle ORM with `postgres.js`, migrations via `drizzle-kit`
- Postgres, connection supplied through a single `DATABASE_URL` environment variable, nothing provider specific in the code
- Object storage through S3 compatible presigned uploads using `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`, so the same code works against Cloudflare R2, Supabase Storage, Backblaze B2, or MinIO locally
- Zod for all input validation, shared between client and server
- `jose` for signed session cookies. Do not add NextAuth, Clerk, or any auth SaaS
- Deployment target: Vercel

Do not add Redis, a queue, tRPC, Prisma, Zustand, Redux, or a component library other than shadcn/ui. Ask before adding any package not named here.

## Hosting constraints you must design around

These are not suggestions. Architect for them from the start.

1. **Request body limit.** Serverless request bodies are capped at roughly 4.5 MB. All file, image, and audio uploads go **directly from the browser to object storage using a presigned URL**. The server issues the presigned URL and later records the metadata. No file bytes ever pass through a Route Handler or a Server Action.
2. **Short function timeouts.** Assume tens of seconds at most. Nothing long running in a request. Transcription is triggered separately and tracked with a status column, never awaited inside the submit request.
3. **No in-process state.** Every function invocation is cold and isolated. Rate limiting, counters, and locks live in Postgres, not in memory.
4. **Connection limits.** The Postgres instance is small and serverless invocations open many connections. Configure `postgres.js` with `max: 1`, `idle_timeout`, and `prepare: false`, and make the client a module level singleton so it survives warm invocations. If a pooled connection string is available, prefer it and document that in the README.
5. **Portability.** I may move the database or the storage bucket to a different provider later. Everything provider specific lives in `lib/db/client.ts` and `lib/storage/`, driven entirely by environment variables. No provider SDK is imported anywhere else in the codebase.
6. **Local development with zero cloud accounts.** `docker-compose.yml` with Postgres and MinIO, plus a `.env.example`. `npm run dev` must work offline.

## Data model

Use Drizzle schema files under `db/schema/`. Use `uuid` primary keys with `gen_random_uuid()`, `timestamptz` everywhere, and soft delete (`deletedAt`) on every table. No hard deletes anywhere in the app.

**projects**
`id, name, description, clientName, color, createdAt, archivedAt, deletedAt`

**workItems**
- `id, projectId`
- `shortRef` (human readable, sequential per project, e.g. `ASA-14`, generated inside a transaction, unique per project)
- `title`, `description` (markdown text, rendered with a sanitizing markdown renderer)
- `type`: `bug` | `feature` | `question` | `change`
- `status`: `new` | `in_progress` | `needs_info` | `ready_to_test` | `done` | `declined`
- `priority`: `low` | `medium` | `high` | `critical` (owner only, never shown to or set by the client)
- `clientImpact`: `blocking` | `annoying` | `nice_to_have` (the submitter sets this instead of priority, because clients mark everything critical)
- `submittedByName`, `submittedByEmail`, `accessLinkId`
- `environment` (jsonb: browser, os, viewport, page url, app version, captured automatically at submit time)
- `createdAt, updatedAt, closedAt, deletedAt`
- Full text search column (`tsvector`, generated) covering title, description, and comment and transcript text kept in sync by a trigger or a maintained search table

**attachments**
`id, workItemId, commentId, kind (image | file | audio), fileName, contentType, sizeBytes, storageKey, width, height, durationSeconds, transcriptText, transcriptStatus (none | pending | done | failed), uploadStatus (pending | complete), createdAt, deletedAt`

**comments**
`id, workItemId, authorName, authorType (owner | client), body, createdAt, deletedAt`

**activityEvents**
`id, workItemId, type, actor, fromValue, toValue, createdAt`
Rendered as a visible timeline on the item so the client can see progress without asking me.

**projectAccessLinks**
`id, projectId, tokenHash, label, canViewAllItems, expiresAt, revokedAt, lastUsedAt, createdAt`
Store only a hash of the token, never the raw token.

**rateLimits**
`key, windowStart, count` for Postgres backed rate limiting.

## Access model

Two roles, deliberately asymmetric.

**Owner (me):** one admin account. Email and password hash come from environment variables, verified with `bcrypt` or `argon2`, session issued as a signed httpOnly `jose` JWT cookie. No signup flow, no password reset UI, no user table.

**Client:** no account at all. I generate a share link per project: `/p/{token}`. Opening it sets a scoped, httpOnly cookie granting access to that project only. On first visit the client enters name and email once, kept in localStorage and attached to everything they submit. Links are labelled ("Ministry UAT team"), revocable, and can be given an expiry.

`canViewAllItems` decides whether the client sees every item in the project or only items submitted through their link. Default to seeing everything, since transparency is the point.

Enforce scoping in one place: a `requireProjectAccess(request)` helper in `lib/auth/` that every client facing Route Handler and Server Component calls first. Never scatter access checks through query code. Write tests for this specifically.

## MVP features

### 1. Capture, and make this excellent

This feature is the reason the app exists. Spend the effort here.

- **Clipboard paste for images.** A paste handler on the submit form and on the comment box. `Ctrl+V` / `Cmd+V` of a screenshot attaches it immediately, shows a thumbnail with an upload progress ring, and inserts nothing into the text body. Multiple images per item. Drag and drop and a plain file input exist as fallbacks, but paste is the primary path and the UI says so: "Paste a screenshot anywhere in this form".
- **Voice memo.** In browser `MediaRecorder`, one record button, live timer and a simple level meter, stop, playback, re-record, discard. Max 3 minutes enforced on both sides. Must work on iOS Safari: check the supported mime type at runtime and fall back from `audio/webm` to `audio/mp4` rather than assuming.
- **Transcription.** After the upload completes, the client calls a `POST /api/attachments/{id}/transcribe` route which sets status to `pending`, calls the provider, and stores the text. Put it behind a `TranscriptionProvider` interface with a no-op implementation as the default so the app runs with no API key configured. Show the transcript under the audio player, collapsible, and include it in search. I do not want to listen to voice notes in order to triage.
- **File attachments.** Any file up to 25 MB, size enforced when issuing the presigned URL. Reject executable content types. Show file type icon, size, and a download link.
- Storage keys are random, never derived from the original filename. Serve private objects through short lived presigned GET URLs generated per request. The bucket is never public.
- Uploads are two phase: `POST /api/uploads/presign` creates an `attachments` row with `uploadStatus = pending` and returns the URL, then `POST /api/uploads/complete` marks it complete with real dimensions and duration. A daily cleanup route deletes rows stuck in `pending` for more than 24 hours.

### 2. Client submit flow

- `/p/{token}` shows a prominent "Report something" button and the list of existing items with status.
- The submit form is short: Title, Description, Type, Impact, attachments. Nothing else. No priority, no assignee, no due date.
- After submitting, show the item and its `shortRef`, and make clear they can add screenshots or comments to it later.
- Mobile must genuinely work. On phones, replace the paste hint with camera capture and gallery picker. Test the recording flow on iOS.

### 3. Owner board

- Kanban grouped by status with drag and drop, plus a dense list view toggle.
- Filters: project, type, status, impact, submitter, has attachments, and free text search across title, description, comments, and transcripts.
- Item detail opens in a side panel, not a route change, so triage does not lose board context.
- Bulk select for status changes.
- Keyboard shortcuts: `n` new, `/` search, `j`/`k` navigate, `Esc` close, `1` to `6` set status on the focused item.

### 4. Conversation

- Threaded comments on every item, with the same paste and voice capture as the submit form.
- `needs_info` makes the item visually stand out in the client's list, so it is obvious the ball is in their court.
- Activity timeline interleaved with comments.

### 5. Notifications

- Owner: a `Notifier` interface with an ntfy implementation and a no-op default, fired on new item and new client comment, coalescing several events inside a few minutes into one message.
- Client: optional email on status change to `ready_to_test` and `done`, behind an `EmailSender` interface with a console implementation by default and a Resend implementation available.

### 6. Export

- CSV and markdown export of the current filtered view, attachments listed as links. This is my escape hatch back to a spreadsheet and my path into Azure DevOps later.

## Explicitly out of scope for v1

Sprints, story points, time tracking, burndown charts, dependencies, subtasks, custom fields, multiple assignees, roles beyond owner and client, SSO, i18n, a native mobile app, realtime collaborative editing, websockets. Do not build these. Use polling where freshness matters. Leave the schema open enough that subtasks and Azure DevOps sync could be added later without a rewrite.

## UI direction

Modern, quiet, confident. Closer to Linear or Height than to Jira or a Bootstrap admin template.

- Light and dark mode following system preference, with a manual toggle
- One neutral gray scale plus a single accent color. Status colors appear as small dots or thin left borders, never as large blocks of color
- Type: Inter or the system stack, tight heading sizes, generous body line height
- Subtle 1px borders and small radii instead of heavy drop shadows
- Real empty states with a suggested next action, never a blank panel
- Skeletons on load, optimistic updates on status changes, toast with undo on failure
- Image thumbnails open in a lightbox with keyboard navigation
- The client facing surface is calmer than mine: larger text, fewer controls, no jargon. The word "ticket" never appears anywhere. Use "request"
- Accessible: visible focus rings, a label on every control, `aria-live` on toasts, a keyboard reachable alternative to drag and drop

## Engineering conventions

- Directory layout: `app/(owner)/`, `app/(client)/`, `app/api/`, `lib/`, `db/`, `components/ui/` for shadcn primitives and `components/` for app components
- Route Handlers stay thin: parse with Zod, call a function in `lib/`, map to a response. No Drizzle queries inline in a route file
- All errors return a consistent JSON shape. Never leak stack traces or SQL to the client
- Structured logging with request correlation ids
- Rate limit every anonymous endpoint per access link and per IP, backed by the `rateLimits` table
- Sanitize rendered markdown. Assume client submitted content is hostile
- Set security headers and a strict CSP in `next.config.ts`
- No secrets in source. `.env.local` locally, Vercel project environment variables in production, and a complete `.env.example` checked in
- Tests: Vitest for unit tests on validation, status transitions, and `shortRef` generation. Playwright for two end to end paths: anonymous submit with an attachment, and access link revocation returning 404. Do not chase coverage; cover access scoping and the upload path thoroughly

## How I want you to work

Nobody is at the keyboard. This is an unattended overnight run. You will not receive an
answer to any question you ask, so do not ask any. Decide, record the decision, and keep
moving. I will read everything in the morning.

### State lives on disk, not in your context

Your session may end at any point and be restarted from scratch. Before doing anything,
read `CLAUDE.md`, `PLAN.md`, and `PROGRESS.md`. Assume you remember nothing else.

On the first run, create:
- `CLAUDE.md`: stack, hosting constraints, directory layout, conventions, and the rule
  that dependencies outside the approved list are not to be added
- `PLAN.md`: the phases below broken into numbered, individually verifiable tasks
- `PROGRESS.md`: every task with a status of `todo`, `doing`, `done`, or `blocked`, the
  commit sha that completed it, and a one line note
- `docs/decisions.md`: append an entry every time you make a choice this spec did not make
  for you, including anything you would otherwise have asked me about

Update `PROGRESS.md` after every single task, before starting the next one. It is the only
thing standing between a crash and lost work.

### The loop

1. Read the three state files.
2. Pick the first task that is not `done`. Mark it `doing`.
3. Implement it.
4. Run `npm run verify`. If it fails, fix it and run again. Up to five attempts. If it
   still fails, mark the task `blocked`, write exactly what fails and what you tried into
   `PROGRESS.md`, and move to the next task that does not depend on it.
5. `git add -A && git commit` with a message naming the task.
6. Mark the task `done` with its commit sha. Go to 1.

Never leave the working tree dirty at the end of a turn. Commit or revert.

### Verification is not optional

Add this to `package.json` in phase 1 and keep it passing:

```json
"verify": "npm run typecheck && npm run lint && npm run build && npm run test && npm run test:e2e"
```

A task is not done because the code looks right. It is done when `npm run verify` passes.
Write the test in the same commit as the code, not in a cleanup phase later.

### Dependencies and decisions

The packages named in the Stack section are approved. If you need something not on that
list, and the alternative is being blocked, add it, but write the reason in
`docs/decisions.md` and flag it at the top of `PROGRESS.md` under `## Needs review`.
Anything that requires an account, an API key, a credit card, or a paid service is out of
scope: implement the interface, ship the no-op provider, and note it.

### Phases

- Phase 1: scaffold, Tailwind and shadcn, Drizzle schema and migrations,
  `docker-compose.yml` with Postgres and MinIO, `docker compose up -d`, seed script,
  `.env.example`, `npm run verify` wired up and passing on an empty project, Playwright
  installed with `npx playwright install chromium`, health check route
- Phase 2: owner auth, project CRUD, work item CRUD, status transitions, activity events
- Phase 3: the full upload pipeline, presign and complete, clipboard paste, voice
  recording, transcription interface, storage abstraction
- Phase 4: access links and the entire client facing UI
- Phase 5: owner board, filters, search, keyboard shortcuts
- Phase 6: comments, notifications, export, polish pass on empty states, dark mode, mobile
- Phase 7: README covering environment variables, running migrations against a remote
  database, and swapping the storage or database provider

### Finishing

When every task is `done` and every acceptance criterion below has been verified by
running something, not by reading code:

1. Run `npm run verify` one final time from a clean checkout.
2. Write `SUMMARY.md`: what was built, what was skipped and why, what needs my review,
   what you would do next, and any acceptance criterion you could not verify.
3. Only then create the file `.agent/DONE`.

Do not create `.agent/DONE` for any other reason. The driver loop re-runs `npm run verify`
itself when it sees that file and deletes it if the run fails, so claiming completion early
just costs you an iteration.

If you finish everything early, do not invent new features. Spend remaining effort on
tests, accessibility, mobile behaviour, and error states.

## Acceptance criteria for v1

- I can create a project, generate a share link, and open it in a private window with no login.
- As that anonymous client I can submit a request with a pasted screenshot and a 30 second voice memo in under 30 seconds, on desktop and on a phone.
- A 20 MB attachment uploads successfully, proving nothing large is passing through a serverless function.
- The transcript appears under the audio once a provider is configured, and the app behaves normally when none is.
- A status change on my board appears on the client's view on their next poll, and is recorded in the activity timeline.
- Revoking a share link makes the client URL return 404 on the next request.
- The whole app runs locally with `docker compose up` plus `npm run dev`, with no cloud account of any kind.
- Changing `DATABASE_URL` and the storage environment variables moves the app to a different provider with no code changes.
