# BuilderQueue

A personal upgrade queuer for Clash of Clans. Paste your in-game village export, see every builder, lab, pet house and Builder Base builder as a timeline lane, queue the *next* upgrade for each lane, and get free Telegram reminders:

- **24h before** a builder frees up → "farm this much loot for your next upgrade"
- **When it frees up** → "start X now" (with inline buttons: Started / Snooze / Skip)
- **Sleep-aware**: nothing lands at 3 a.m.; alerts shift to your wake time or the evening before
- **Loot forecast**: predicts whether you'll have the gold / elixir / dark elixir in time
- **Helper reminders**: Builder's Apprentice and Lab Assistant cooldowns
- **Multiple accounts**: one dashboard, many player tags

> Not affiliated with, endorsed, sponsored, or specifically approved by Supercell. Supercell is not responsible for it. Made under Supercell's Fan Content Policy (supercell.com/fan-content-policy).

## Two ways to use it

| | Hosted site | Run it yourself |
|---|---|---|
| Where | https://builderqueue.vercel.app | Your own computer |
| Setup | None, just sign up | About 15 minutes, once |
| Your data | Stored in the site's database | Never leaves your computer |
| Telegram reminders | Through the site's bot | Through your own bot, while your computer is on |
| Cost | Free | Free |

Both run the same code. The rest of this page is about running it yourself.

## Getting the export in-game

Settings → More Settings → Data Export → Copy. Paste it into the site's import box.

## Run it yourself

Everything runs on your computer: the website, the database (in Docker) and, if you want them, the Telegram bot and the Clash profile lookup. Your villages, queues and settings are stored only in the local database.

### What you need

- **Node.js 22 or newer**: https://nodejs.org
- **Docker Desktop**, running: https://www.docker.com/products/docker-desktop. The local database needs about 2–3 GB of disk.
- **Git**: https://git-scm.com
- macOS or Linux. On Windows, use WSL 2 (Ubuntu) with Docker Desktop's WSL integration turned on, and run every command inside Ubuntu.

### 1. Set up (once)

```bash
git clone https://github.com/digheshravan/builderqueue.git
cd builderqueue
corepack enable
pnpm setup:local
```

`pnpm setup:local` checks your tools, installs the packages, starts the local database and writes your settings files (`apps/web/.env.local`, `apps/worker/.env`, `apps/worker/.env.coc`). It never overwrites settings files that already exist, so it's safe to run again.

If `corepack enable` says permission denied, run `sudo corepack enable`.

### 2. Start it

```bash
pnpm start:all
```

This starts the database, the website and, once you've set them up, the Telegram bot and Clash gateway. Keep the terminal open; Ctrl-C stops everything except the database.

Open **http://localhost:3000** and create your account. Nothing is emailed for real: the 6-digit codes arrive in the local mail inbox at **http://127.0.0.1:54324**.

**Skip the sign-in page (optional).** After you've signed up once, put your account's email in `apps/web/.env.local` as `OWNER_EMAIL=you@example.com` and restart. Every visit from this computer then opens straight on your dashboard. It only works on `http://localhost`; other devices on your network still get the sign-in page.

### 3. Telegram reminders (optional)

You use your own bot, so your reminders don't pass through anyone else's server.

1. In Telegram, message **@BotFather**, send `/newbot` and follow the steps. It gives you a bot username (ending in `bot`) and a token.
2. Put the token in `apps/worker/.env`: `TELEGRAM_BOT_TOKEN=...`
3. Put the username, without `@`, in `apps/web/.env.local`: `TELEGRAM_BOT_USERNAME=...`
4. Restart `pnpm start:all`, then go to **Settings → Connect Telegram** on your local site.

Reminders are sent only while your computer is on and `pnpm start:all` is running. Reminders that came due while it was off are sent, late, once it's running again. For reminders around the clock, run it on an always-on machine; see `docs/SERVER_SETUP.md`.

Keep the token secret. Anyone with it can control your bot.

### 4. Live Clash profiles (optional)

Without this, everything else works; village pages just don't show live profile data.

1. Sign in at https://developer.clashofclans.com and create an API key. For **allowed IP addresses**, enter your home's public IP (search "what is my IP"). If your internet provider changes that IP, make a new key.
2. Put the key in `apps/worker/.env.coc`: `COC_API_TOKEN=...`
3. Restart `pnpm start:all`.

The gateway only listens on your own computer (`127.0.0.1:3021`), and the website talks to it with a secret that setup generated for you.

### Updating to a new version

```bash
git pull
pnpm install
pnpm db:migrate
```

Then restart `pnpm start:all`. `pnpm db:migrate` adds any new database changes and keeps your data.

### Where your data lives, and backups

Your data is in the local database inside Docker. Stopping it with `pnpm db:stop` or restarting your computer keeps it.

These **erase** it, so avoid them unless you mean to start over:

- `pnpm db:reset`
- `supabase stop --no-backup`
- deleting the `supabase_*` volumes in Docker

To make a backup file:

```bash
pnpm exec supabase db dump --data-only -s public,auth -f builderqueue-backup.sql
```

It holds your villages, queues, settings and your login, so keep it somewhere private.

### What still connects to the internet

- **Game art.** Building pictures load from `assets.clashk.ing`, `media.ffycdn.net` and `api-assets.clashofclans.com`. Your browser asks those sites for images only; none of your data is sent.
- **Telegram**, only if you added a bot token.
- **The Clash API**, only if you added an API key. It's asked about the player tags you look up.

### Troubleshooting

- **"Docker isn't running"**: open Docker Desktop, wait until it says it's running, and try again.
- **A port is already in use**: BuilderQueue uses 3000 (website), 3021 (Clash gateway) and 54321–54324 (database, studio and mail inbox). Close whatever else uses them.
- **"Missing worker setting TELEGRAM_BOT_TOKEN"**: the bot was started by hand without a token. Add one (step 3), or use `pnpm start:all`, which skips the bot when there's no token.
- **Sign-up code never arrives**: check http://127.0.0.1:54324. Local codes never go to your real inbox.
- **Looking at the tables**: Supabase Studio runs at http://127.0.0.1:54323.

## For developers

| Command | What it does |
|---|---|
| `pnpm dev` | Website only, on http://localhost:3000 |
| `pnpm worker` | Telegram bot and reminder scheduler |
| `pnpm test` | All tests (database tests run when the local database is up) |
| `pnpm typecheck` / `pnpm lint` | Type and lint checks |
| `pnpm db:types` | Regenerate database types after a migration |
| `pnpm data:sync` | Refresh static game data |

| File | What it covers |
|---|---|
| `CLAUDE.md` | Rules for the coding agent: stack, commands, conventions |
| `docs/PRD.md` | Features, user stories, acceptance criteria |
| `docs/ARCHITECTURE.md` | Stack, services, database schema, key algorithms |
| `docs/DATA_FORMAT.md` | The in-game export JSON, field by field |
| `docs/NOTIFICATIONS.md` | Telegram bot, message templates, sleep-aware rules |
| `docs/ROADMAP.md` | Build phases, with the model and effort to use for each |
| `docs/SECURITY_REVIEW.md` | Security review and fix status |
| `docs/SERVER_SETUP.md` | Running the bot on an always-on Linux machine |
| `PROMPT.md` | The kickoff prompt to paste into the coding agent |
| `NOTICE.md` | Third-party data and licences |
| `tests/fixtures/sample-export.json` | A real export for tests |

## License

BuilderQueue is free software under the [GNU General Public License v3.0](LICENSE). You can use, change and share it; if you share a changed version, it has to stay under the same license with its source available. Third-party data and its licences are listed in `NOTICE.md`.
