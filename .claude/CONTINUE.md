This is a resumed session in an unattended overnight build. You remember nothing from
previous sessions. All state is on disk.

1. Read CLAUDE.md, PLAN.md, and PROGRESS.md.
2. Check `git status` and `git log --oneline -10` to see where the previous session
   actually stopped. If the working tree is dirty, decide whether to finish or revert
   the partial work, then commit or clean it before anything else.
3. Pick the first task in PROGRESS.md that is not `done` and work through the loop in
   the "How I want you to work" section of SPEC.md.
4. Keep going until you run out of context.

Anything marked `blocked` should be retried once at the start of a new session before you
move on, since a fresh context often fixes what a stuck one could not.

Do not ask me anything. Do not stop to summarise and wait. Do not create .agent/DONE
until every acceptance criterion in SPEC.md has been verified by running it.
