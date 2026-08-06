<div align="center">

# TaskDrop

**Client feedback that never turns into an email thread.**

Share one link. Your client reports what's broken — with screenshots and voice
notes — and watches it get fixed. No accounts, no logins, no chasing.

</div>

<div align="center">
  <img src="docs/images/client-board.png" alt="The client's view: a project page with a four-stage Kanban of their requests, with one column highlighted because it needs their reply" width="820">
  <p><em>What your client sees when they open the link. No sign-up, no password.</em></p>
</div>

---

## The problem

You build things for people who are not engineers. When something is wrong they
email you a blurry photo of their screen, or send a WhatsApp voice note, or say
"the button doesn't work" with no page, no browser, no context. You lose track
of what's outstanding, and they lose track of what you've already fixed.

TaskDrop gives each client a single unauthenticated link. They paste a
screenshot, record a voice memo, and hit submit. You get a board with the
browser, OS, and page URL already attached.

## What it does

- **One share link per client.** No account, no password, no invite email.
  Revoke a link and it 404s immediately.
- **Paste a screenshot anywhere** in the report form — the primary capture path,
  not a file picker buried behind a button.
- **Voice notes**, up to three minutes, with optional transcription.
- **A Kanban both sides understand.** You see New / In progress / Blocked /
  Done; your client sees the same four stages with the blocked column renamed
  **Needs you**, because it's the only one that's a to-do for them.
- **Threaded comments** on every request, with the same paste-and-record capture.
- **Environment captured automatically** — browser, OS, viewport, and page URL,
  so you never have to ask.
- **CSV and Markdown export** of whatever the board is currently filtered to.
- **A daily submission cap** per share link and per IP, so an unauthenticated
  endpoint can't be used to flood your database.

<div align="center">
  <img src="docs/images/owner-board.png" alt="The owner's board: a four-column Kanban with filters, search, and export controls" width="820">
  <p><em>Your side: drag between stages, or press <code>1</code>–<code>6</code> on a focused card.</em></p>
</div>

## Runs on almost nothing

TaskDrop is built for one engineer and a handful of clients, so it needs
**a Postgres database and nothing else**:

- **No object storage account.** Uploaded screenshots and voice notes go in the
  database by default, so they're covered by the same backup as everything else.
  Point `STORAGE_DRIVER=s3` at R2/B2/MinIO if you'd rather.
- **No Redis, no queue, no cron service.** Rate limits and counters live in
  Postgres; scheduled cleanup is a plain HTTP route.
- **No auth SaaS.** One owner account from environment variables, signed cookies
  via `jose`.
- **No email provider required.** Notifications fall back to a no-op, or push to
  [ntfy.sh](https://ntfy.sh) with a topic name.

## Quick start

Everything runs offline. `docker-compose.yml` provides Postgres (and MinIO, only
if you want to try the S3 driver).

```bash
git clone <your-fork-url> taskdrop && cd taskdrop
npm install
cp .env.example .env.local

docker compose up -d --wait postgres
npm run db:migrate
npm run seed          # optional: a demo project with sample requests
npm run dev
```

Before you can sign in, set two values in `.env.local`:

```bash
# 1. a signing secret
openssl rand -base64 32

# 2. a bcrypt hash of the password you want
node -e "console.log(require('bcryptjs').hashSync('your-password', 10))"
```

Paste them into `SESSION_SECRET` and `OWNER_PASSWORD_HASH`.

> **Gotcha:** escape every `$` in the hash as `\$`. A bcrypt hash is mostly
> `$`-delimited segments, and Next's env loader treats an unescaped `$word` as a
> variable reference — silently turning your hash into something that will never
> verify.

Open <http://localhost:3000>, sign in at `/login`, create a project, and copy its
access link. Open that link in a private window to see exactly what your client
sees.

## Configuration

Every variable is documented inline in [`.env.example`](./.env.example).

| Variable | Required | Notes |
|---|---|---|
| `DATABASE_URL` | yes | **The only** database input. Never split into `PGHOST`/`PGUSER`/etc. |
| `OWNER_EMAIL` | yes | Single admin login. No signup flow, no user table. |
| `OWNER_PASSWORD_HASH` | yes | bcrypt hash, never the plaintext. Escape `$` as `\$`. |
| `SESSION_SECRET` | yes | Signs session cookies and storage URLs. `openssl rand -base64 32`. |
| `STORAGE_DRIVER` | no | `postgres` (default) keeps files in the database — no object-storage account. `s3` uses any S3-compatible store. |
| `NEXT_PUBLIC_MAX_UPLOAD_MB` | no | Upload ceiling, default `4`. See the note below before raising it. |
| `MAX_POSTS_PER_DAY` | no | Client submissions allowed per UTC day, default `100`. Counted per share link **and** per IP. `0` freezes submissions. |
| `S3_*`, `NEXT_PUBLIC_S3_ENDPOINT` | only with `STORAGE_DRIVER=s3` | Endpoint, region, bucket, keys. Ignored by the default driver. |
| `TRANSCRIPTION_PROVIDER` | no | `none` (default) runs a no-op — voice notes still upload and play, just without a transcript. |
| `CRON_SECRET` | no | Bearer token for the scheduled cleanup routes (see `vercel.json`). |
| `NTFY_TOPIC` | no | Unset uses a no-op notifier. Set it for push notifications on new client activity. |
| `RESEND_API_KEY`, `EMAIL_FROM` | no | Both unset logs emails to the console instead of sending. |

### About the upload limit

With `STORAGE_DRIVER=postgres`, file bytes travel through a Route Handler, and
**Vercel rejects any request body over 4.5 MB** before your code runs. The
default cap is therefore 4 MB. If you self-host, or use `STORAGE_DRIVER=s3`
(where the browser uploads straight to the bucket and never touches the app),
raise `NEXT_PUBLIC_MAX_UPLOAD_MB` freely.

## Deploying

Any host that runs Next.js and can reach a Postgres database. Vercel is the
default target:

1. Create a Postgres database (Neon, Supabase, Render, or your own).
2. Import the repo into Vercel.
3. Set the environment variables above as Vercel project env vars.
4. Run `npm run db:migrate` once, pointed at the production `DATABASE_URL`.

`vercel.json` registers two daily crons (stale-upload cleanup and a
notification flush); both authenticate with `CRON_SECRET`.

### Notifications on Vercel's free plan

Vercel's Hobby plan runs a cron **at most once per day**, so the daily flush in
`vercel.json` is only a safety net — on its own it would turn "coalesce a burst
of updates into one message within a few minutes" into one message a day.

If you want timely notifications without upgrading, enable the included GitHub
Actions workflow (`.github/workflows/flush-notifications.yml`), which pings the
same authenticated endpoint every 10 minutes. Add two repository secrets:

| Secret | Value |
|---|---|
| `APP_URL` | your deployment URL, no trailing slash |
| `CRON_SECRET` | the same value as the deployment's env var |

Without those secrets the workflow exits quietly, so forks need no setup. Any
external scheduler hitting `GET /api/notify/flush` with a
`Authorization: Bearer $CRON_SECRET` header works just as well.

## Architecture

Deliberately boring, and shaped by a few hard constraints:

| Constraint | Consequence |
|---|---|
| Serverless request body caps | Uploads are a presign → PUT → complete handshake, so bytes never ride along with form data. |
| Every invocation is cold and isolated | Rate limits and counters live in Postgres, never in memory. |
| Short function timeouts | Transcription is triggered after upload and tracked with a status column, never awaited inline. |
| Portability | Everything provider-specific lives in `lib/db/` and `lib/storage/`, driven entirely by env vars. |

All application tables live in a dedicated `task_drop` Postgres schema, never
`public` — so TaskDrop can share a database with something else without
colliding. Nothing is ever hard-deleted; every table carries `deletedAt`, which
is what makes the ten-second undo after deleting a project real rather than
cosmetic.

`docs/decisions.md` is an append-only log of every non-obvious choice and why it
was made — including the ones that turned out to be wrong.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind v4 + shadcn/ui ·
TanStack Query · Drizzle ORM + `postgres.js` · Zod · `jose` · Vitest + Playwright.

## Development

```bash
npm run dev          # dev server
npm run test         # Vitest
npm run test:e2e     # Playwright
npm run verify       # typecheck + lint + build + both test suites
```

`npm run verify` is the gate — a change isn't done because it looks right, it's
done when verify passes. It brings its own infrastructure up first, so it works
from a clean checkout.

> **Note:** the test suites write to whatever `DATABASE_URL` points at. Point
> them at a local or throwaway database, never production.

## Contributing

Issues and pull requests are welcome. Two things that will make review easy:

- Run `npm run verify` before opening a PR.
- Write the test in the same commit as the code, and append a line to
  `docs/decisions.md` for anything non-obvious.

The word "ticket" never appears in client-facing UI — it's always "request".
Small thing, but the whole point is that this doesn't feel like a bug tracker to
the person on the other end of the link.

## License

Not yet chosen — see the note at the top of the repository's issues, or add the
license you want before publishing. MIT is the usual choice for a project like
this; until a `LICENSE` file exists, default copyright applies and others have
no right to reuse the code.
