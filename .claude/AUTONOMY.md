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
