# Overnight autonomous build: setup

Goal: start it tonight, walk away, find a finished and self verified project in the morning.

## What you need before you start

1. Node 20+ and Docker Desktop installed, with Docker set to start at login and actually running.
2. Claude Code authenticated. Run `claude auth status` and make sure it exits 0.
3. An empty folder, and nothing else valuable in it.
4. Git initialised with one empty commit, so every later state is recoverable:
   ```bash
   cd ~/projects/taskdrop
   git init && git commit --allow-empty -m "start"
   ```

## Files to place in the folder

```
taskdrop/
  SPEC.md                  <- the build prompt, with its "How I want you to work"
                              section replaced by AUTONOMY.md
  run-overnight.sh         <- the driver loop
  .claude/settings.json    <- deny rules
  .agent/KICKOFF.md        <- first iteration prompt
  .agent/CONTINUE.md       <- every later iteration prompt
```

`AUTONOMY.md` is not a separate file at runtime. Paste its contents into `SPEC.md`
in place of the `## How I want you to work` section. If you leave the original
section in, the agent will stop and wait for your approval at the end of phase 1
and you will find nothing done in the morning.

## Do not give it your Render database tonight

Build against the local Docker Postgres only. Leave `DATABASE_URL` in `.env.local`
pointing at `postgres://postgres:postgres@localhost:5432/taskdrop`. An unattended
agent running generated migrations against a live database you cannot back up (Render
free Postgres has no backups) is not a risk worth taking for a convenience you do not
need until deploy day. Point it at Render yourself tomorrow, awake, after you have read
the migrations.

## Starting it

```bash
cd ~/projects/taskdrop
chmod +x run-overnight.sh
docker compose up -d          # only after phase 1 has written docker-compose.yml
NTFY_TOPIC=your-topic tmux new -d -s taskdrop './run-overnight.sh'
```

On the very first run there is no `docker-compose.yml` yet, so just start the loop.
Phase 1 writes the compose file and brings the containers up itself.

Check on it from your phone through Termius with `tmux attach -t taskdrop`, or just
read `.agent/run.log` and `PROGRESS.md`.

## What you will find in the morning

- `.agent/run.log`: the full transcript of every iteration
- `PROGRESS.md`: what is done, what is not, and what it got stuck on
- `docs/decisions.md`: every non obvious choice it made without you
- `git log`: one commit per completed task, so you can read the build in order
- `.agent/DONE`: present only if `npm run verify` passed on a real run

## Honest note on the risk

`bypassPermissions` executes every file write, shell command, and network call with no
confirmation. Anthropic's own guidance is that it is for containers and sandboxed CI, not
a laptop, and an unattended overnight agent loop is the highest risk way to use it. Deny
rules and hooks are still evaluated in this mode, which is why `.claude/settings.json`
matters, but deny rules are string matching against commands, not a sandbox. They raise
the floor. They do not make this safe.

The mitigations that actually matter here, in order: a dedicated empty folder, a git
commit before you start, no production credentials anywhere on the path, and Docker
containers rather than anything installed system wide. If you would rather have a real
boundary, run the whole thing in a container instead:

```dockerfile
FROM node:22-slim
RUN apt-get update && apt-get install -y git curl && rm -rf /var/lib/apt/lists/*
RUN npm install -g @anthropic-ai/claude-code
RUN useradd -m -s /bin/bash agent
USER agent
WORKDIR /work
```

The flag refuses to run as root, hence the non root user. Mount the project folder,
run Postgres and MinIO on the host, and point the container at `host.docker.internal`.
