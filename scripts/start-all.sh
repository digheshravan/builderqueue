#!/usr/bin/env bash
# Starts everything for local development in one terminal:
#   Docker -> Supabase -> website (:3000) + Telegram bot + Clash gateway (:3021)
# Output is prefixed per service. Ctrl-C stops the web, bot and gateway (the database keeps running;
# stop it with `pnpm db:stop`). Services that are already running are skipped.
set -uo pipefail

cd "$(dirname "$0")/.."

say() { printf '\033[1m[start]\033[0m %s\n' "$*"; }
port_busy() { lsof -iTCP:"$1" -sTCP:LISTEN -n -P >/dev/null 2>&1; }
# True when the settings file sets this name to a non-empty value.
has_setting() { [ -f "$1" ] && grep -Eq "^$2=.+" "$1"; }

# Prefix each line of a service's output with its name.
run() {
  local name=$1
  shift
  "$@" 2>&1 | while IFS= read -r line; do printf '[%s] %s\n' "$name" "$line"; done &
}

# 1. Docker
if ! docker info >/dev/null 2>&1; then
  [ "$(uname)" = "Darwin" ] || { say "Docker isn't running. Start it, then run this again."; exit 1; }
  say "Opening Docker…"
  open -a Docker
  for _ in $(seq 1 60); do
    docker info >/dev/null 2>&1 && break
    sleep 2
  done
  docker info >/dev/null 2>&1 || { say "Docker didn't start. Open Docker Desktop and try again."; exit 1; }
fi

# 2. Supabase (prints keys, so keep its output quiet)
if curl -s -o /dev/null --max-time 3 http://127.0.0.1:54321/auth/v1/health; then
  say "Database already running."
else
  say "Starting the database…"
  pnpm db:start >/dev/null 2>&1 || { say "Supabase failed to start. Run 'pnpm db:start' to see why."; exit 1; }
fi

trap 'trap - INT TERM EXIT; say "Stopping…"; kill 0 2>/dev/null; wait 2>/dev/null' INT TERM EXIT

# 3. Website, bot and gateway
if port_busy 3000; then say "Website already running on :3000, skipping."; else run web pnpm dev; fi

# Telegram allows only one bot poller at a time.
if ! has_setting apps/worker/.env TELEGRAM_BOT_TOKEN; then
  say "No TELEGRAM_BOT_TOKEN in apps/worker/.env, so Telegram reminders are off."
elif pgrep -f "tsx src/index.ts" >/dev/null; then
  say "Bot already running, skipping."
else
  run bot pnpm worker
fi

if ! has_setting apps/worker/.env.coc COC_API_TOKEN; then
  say "No COC_API_TOKEN in apps/worker/.env.coc, so live Clash profiles are off."
elif port_busy 3021; then
  say "Clash gateway already running on :3021, skipping."
else
  run coc pnpm --filter worker coc
fi

say "Website: http://localhost:3000 · Mail inbox: http://127.0.0.1:54324 · Ctrl-C to stop."
wait
