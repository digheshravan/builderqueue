#!/usr/bin/env bash
# One-time setup for running BuilderQueue on your own computer:
#   checks the tools, installs packages, starts the local database in Docker and writes the
#   settings files (apps/web/.env.local, apps/worker/.env, apps/worker/.env.coc).
# Existing settings files are never overwritten. Safe to run again.
set -euo pipefail

cd "$(dirname "$0")/.."

say() { printf '\033[1m[setup]\033[0m %s\n' "$*"; }
fail() { say "$*"; exit 1; }

# 1. Tools
command -v node >/dev/null || fail "Node.js is missing. Install Node 22 or newer from https://nodejs.org"
node_major=$(node -p 'process.versions.node.split(".")[0]')
[ "$node_major" -ge 22 ] || fail "Node $node_major is too old. Install Node 22 or newer from https://nodejs.org"
command -v docker >/dev/null || fail "Docker is missing. Install Docker Desktop from https://www.docker.com/products/docker-desktop"
docker info >/dev/null 2>&1 || fail "Docker is installed but not running. Start Docker Desktop, then run this again."
if ! command -v pnpm >/dev/null; then
  say "Turning on pnpm (comes with Node through Corepack)…"
  corepack enable 2>/dev/null || fail "Couldn't turn on pnpm. Run 'npm install -g corepack && corepack enable', then run this again."
fi

# 2. Packages
say "Installing packages…"
pnpm install

# 3. Local database (Supabase in Docker). The first start downloads the images.
if curl -s -o /dev/null --max-time 3 http://127.0.0.1:54321/auth/v1/health; then
  say "Local database already running."
else
  say "Starting the local database. The first time downloads a few GB and takes a few minutes…"
  pnpm db:start >/dev/null || fail "The local database didn't start. Run 'pnpm db:start' to see why."
fi

status=$(pnpm exec supabase status -o env 2>/dev/null)
value() { printf '%s\n' "$status" | sed -n "s/^$1=\"\(.*\)\"$/\1/p" | head -n 1; }
api_url=$(value API_URL)
anon_key=$(value ANON_KEY)
service_key=$(value SERVICE_ROLE_KEY)
[ -n "$api_url" ] && [ -n "$anon_key" ] && [ -n "$service_key" ] ||
  fail "Couldn't read the local database keys. Run 'pnpm exec supabase status' to check it."

# 4. Settings files. The keys below belong to your local database only.
secret=$(node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))')

write_once() {
  local file=$1
  if [ -e "$file" ]; then
    say "Kept your existing $file"
    return
  fi
  (umask 077 && cat >"$file")
  say "Wrote $file"
}

write_once apps/web/.env.local <<EOF
NEXT_PUBLIC_SUPABASE_URL=$api_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=$anon_key
SUPABASE_SERVICE_ROLE_KEY=$service_key
APP_URL=http://localhost:3000

# Optional: your Telegram bot's username, without @ (see README, Telegram reminders).
TELEGRAM_BOT_USERNAME=

# Optional: live Clash profiles through the local gateway (see README, Clash profiles).
COC_GATEWAY_URL=http://127.0.0.1:3021/internal/coc
COC_INTERNAL_SECRET=$secret

# Optional: skip the sign-in page on this computer. Put your account's email here after you
# sign up once. Only works with 'pnpm dev' and only for http://localhost.
OWNER_EMAIL=
EOF

write_once apps/worker/.env <<EOF
NEXT_PUBLIC_SUPABASE_URL=$api_url
SUPABASE_SERVICE_ROLE_KEY=$service_key
APP_URL=http://localhost:3000
# Your own bot's token from @BotFather in Telegram. Leave empty to run without reminders.
TELEGRAM_BOT_TOKEN=
EOF

write_once apps/worker/.env.coc <<EOF
NEXT_PUBLIC_SUPABASE_URL=$api_url
SUPABASE_SERVICE_ROLE_KEY=$service_key
COC_GATEWAY_PORT=3021
COC_INTERNAL_SECRET=$secret
# Your key from https://developer.clashofclans.com. Leave empty to run without live profiles.
COC_API_TOKEN=
EOF

say "Done. Start everything with: pnpm start:all"
say "Then open http://localhost:3000 and create your account. Sign-up codes arrive in the local"
say "mail inbox at http://127.0.0.1:54324 (nothing is emailed for real)."
