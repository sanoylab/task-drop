#!/usr/bin/env bash
# Unattended overnight build driver, with no path to surprise billing.
#
# Usage:
#   NTFY_TOPIC=my-topic ./run-overnight.sh
#
# Optional:
#   MODEL=opus            default sonnet, which goes much further per limit window
#   MAX_HOURS=10          wall clock stop, default 10
#   MAX_ITER=40           iteration stop, default 40
#   MAX_BUDGET_USD=5      only meaningful on Console API billing, ignored otherwise
#   FORCE=1               start even if an API key is present in the environment
#
# Stop it at any time by creating the file .agent/STOP
set -uo pipefail

cd "$(cd "$(dirname "$0")" && pwd)"
mkdir -p .agent
LOG=".agent/run.log"
MODEL="${MODEL:-sonnet}"
MAX_ITER="${MAX_ITER:-40}"
MAX_HOURS="${MAX_HOURS:-10}"
NTFY_TOPIC="${NTFY_TOPIC:-}"
MAX_BUDGET_USD="${MAX_BUDGET_USD:-}"
LIMIT_WAIT="${LIMIT_WAIT:-1800}"        # 30 minutes between usage-limit retries
MAX_LIMIT_WAITS="${MAX_LIMIT_WAITS:-16}" # give up after ~8 hours of waiting

# --- single-instance lock ----------------------------------------------------
# Two supervisors against one working tree race on git and PROGRESS.md, so only
# one may run. The lock records this shell's PID and is removed on exit; a lock
# left behind by a dead process is treated as stale and reclaimed.
LOCKFILE=".agent/run.pid"
if [ -f "$LOCKFILE" ]; then
  OLDPID=$(cat "$LOCKFILE" 2>/dev/null)
  case "$OLDPID" in
    '' | *[!0-9]*) OLDPID='' ;;   # empty or non-numeric: treat as stale
  esac
  if [ -n "$OLDPID" ] && ps -p "$OLDPID" -o command= 2>/dev/null | grep -q 'run-overnight'; then
    echo "run-overnight.sh is already running as PID $OLDPID."
    echo "Stop that one first, or create .agent/STOP and wait for it to exit."
    exit 1
  fi
  echo "Reclaiming stale lock ${LOCKFILE} (no run-overnight.sh at PID ${OLDPID:-unreadable})."
  rm -f "$LOCKFILE"
fi
echo $$ > "$LOCKFILE"
trap 'rm -f "$LOCKFILE"' EXIT
trap 'rm -f "$LOCKFILE"; exit 130' INT TERM HUP

notify() {
  [ -n "$NTFY_TOPIC" ] && curl -s -d "$1" "https://ntfy.sh/$NTFY_TOPIC" >/dev/null 2>&1
  return 0
}
log() { echo "$1" | tee -a "$LOG"; }

# --- billing guard -----------------------------------------------------------
# A key in the environment makes Claude Code bill the Console account per token.
# A Claude subscription cannot be overspent: it pauses at the limit and costs nothing.
if [ -n "${ANTHROPIC_API_KEY:-}" ] || [ -n "${ANTHROPIC_AUTH_TOKEN:-}" ] && [ "${FORCE:-0}" != "1" ]; then
  echo "ANTHROPIC_API_KEY is set, which routes this run to per-token API billing."
  echo "Unset it and re-run, or start with FORCE=1 if that is what you want."
  exit 1
fi

BUDGET_FLAG=""
[ -n "$MAX_BUDGET_USD" ] && BUDGET_FLAG="--max-budget-usd $MAX_BUDGET_USD"

command -v caffeinate >/dev/null && caffeinate -dimsu -w $$ &

DEADLINE=$(( $(date +%s) + MAX_HOURS * 3600 ))
log "=== run started $(date), model $MODEL, deadline $(date -r "$DEADLINE" 2>/dev/null || echo "+${MAX_HOURS}h") ==="
notify "TaskDrop: overnight build started on $MODEL"

iter=0
fails=0
limit_waits=0

while :; do

  [ -f .agent/STOP ] && { log "=== STOP file present, exiting ==="; notify "TaskDrop: stopped by STOP file"; exit 0; }

  if [ "$(date +%s)" -ge "$DEADLINE" ]; then
    log "=== ${MAX_HOURS}h deadline reached after $iter iterations ==="
    notify "TaskDrop: time limit reached after $iter iterations"
    exit 0
  fi
  [ "$iter" -ge "$MAX_ITER" ] && { log "=== iteration cap reached ==="; notify "TaskDrop: iteration cap reached"; exit 0; }

  # Independent verification of any completion claim.
  if [ -f .agent/DONE ]; then
    log "--- DONE claimed, verifying independently ---"
    if npm run verify >>"$LOG" 2>&1; then
      log "=== verified complete after $iter iterations ==="
      notify "TaskDrop: finished and verified after $iter iterations"
      exit 0
    fi
    log "--- verify failed, clearing DONE and continuing ---"
    rm -f .agent/DONE
  fi

  iter=$((iter + 1))
  log "=== iteration $iter :: $(date) ==="

  if [ -f PLAN.md ]; then PROMPT_FILE=".agent/CONTINUE.md"; else PROMPT_FILE=".agent/KICKOFF.md"; fi

  OUT=".agent/iter-${iter}.log"
  claude -p "$(cat "$PROMPT_FILE")" \
    --permission-mode bypassPermissions \
    --model "$MODEL" \
    --verbose \
    --output-format text \
    $BUDGET_FLAG >"$OUT" 2>&1
  status=$?
  cat "$OUT" >>"$LOG"

  # --- classify the exit ------------------------------------------------------
  if grep -qiE "usage limit|rate.?limit|limit reached|resets at|429|quota" "$OUT"; then
    limit_waits=$((limit_waits + 1))
    if [ "$limit_waits" -gt "$MAX_LIMIT_WAITS" ]; then
      log "=== usage limit still active after $limit_waits waits, giving up for tonight ==="
      notify "TaskDrop: usage limit persists, run stopped. Resume with ./run-overnight.sh"
      exit 0
    fi
    log "--- usage limit hit, waiting $((LIMIT_WAIT / 60))m (wait $limit_waits of $MAX_LIMIT_WAITS) ---"
    notify "TaskDrop: usage limit reached, waiting $((LIMIT_WAIT / 60))m then retrying"
    iter=$((iter - 1))   # a blocked attempt does not burn an iteration
    sleep "$LIMIT_WAIT"
    continue
  fi

  if grep -qiE "budget limit reached" "$OUT"; then
    log "=== spend cap of \$$MAX_BUDGET_USD reached, stopping ==="
    notify "TaskDrop: spend cap reached, run stopped"
    exit 0
  fi

  if [ "$status" -ne 0 ]; then
    fails=$((fails + 1))
    [ "$fails" -ge 5 ] && { log "=== 5 consecutive failures, stopping ==="; notify "TaskDrop: 5 failures in a row, check .agent/run.log"; exit 1; }
    backoff=$(( fails * 300 ))
    log "--- exit $status, failure $fails of 5, sleeping ${backoff}s ---"
    sleep "$backoff"
  else
    fails=0
    sleep 20
  fi
done
