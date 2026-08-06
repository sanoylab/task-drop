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
