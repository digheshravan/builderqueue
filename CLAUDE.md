# CLAUDE.md — agent instructions for BuilderQueue

Read `docs/PRD.md`, `docs/ARCHITECTURE.md` and `docs/DATA_FORMAT.md` before writing code. Work one phase from `docs/ROADMAP.md` at a time and stop at the end of each phase for review.

## Stack (do not swap without asking)

- **Monorepo**: pnpm workspaces
  - `apps/web`: Next.js (App Router) + TypeScript + Tailwind + shadcn/ui
  - `apps/worker`: Node + TypeScript. Runs the reminder scheduler and the Telegram bot (grammY, long polling) for self-hosted setups
  - `packages/telegram`: the bot and reminder delivery, shared by the worker and the hosted website
  - `packages/core`: pure TypeScript, no I/O. Export parser, ID→name mapping, lane building, reconciliation, sleep-aware scheduling, loot forecast. **All game logic lives here.**
  - `packages/db`: Supabase client, SQL migrations, generated types
- **Database/auth**: Supabase (Postgres + email/password auth with emailed 6-digit codes for sign-up confirmation, code sign-in and password reset), free tier
- **Notifications**: Telegram Bot API (free). Web Push is optional, in Phase 7
- **Hosting**: web on Vercel (free). On the hosted site the bot runs as a Telegram webhook on Vercel and a Supabase `pg_cron` job calls the reminder route every minute, so no always-on machine is needed (`docs/HOSTED_TELEGRAM.md`). Self-hosters run the worker, which long-polls Telegram and needs no public URL

## Commands

```bash
pnpm start:all    # everything locally: Docker, Supabase, web, worker, Clash gateway
pnpm dev          # web
pnpm worker       # worker + bot
pnpm test         # vitest, all packages
pnpm typecheck
pnpm lint
pnpm db:migrate   # apply supabase/migrations
pnpm data:sync    # refresh static game data (see DATA_FORMAT.md)
```

## Rules

1. `packages/core` must stay pure and deterministic: pass `now` in as an argument, never call `Date.now()` inside core. Every core function gets unit tests that use `tests/fixtures/sample-export.json`.
2. Store all times as UTC `timestamptz` / epoch seconds. Convert to the user's timezone (default `Asia/Kolkata`) only for display and sleep-window math.
3. Never trust pasted JSON. Validate it with zod. Reject anything over 1 MB. Never render export strings as HTML.
4. Don't guess game data. Names, costs, durations and Town Hall requirements come from the synced static data file. If an ID is missing, show `Unknown (ID 1000108)` and log it. Never invent a name.
5. Reminder generation is idempotent: when a lane, queue item, loot setting or sleep setting changes, delete that lane's `pending` reminders and regenerate them.
6. Secrets (`TELEGRAM_BOT_TOKEN`, `SUPABASE_SERVICE_ROLE_KEY`) live only in env files that are listed in `.gitignore`. The service role key is used only in the worker and in server actions, never in client code.
7. Use Row Level Security on every table: a user sees only their own accounts.
8. Keep components small. Server actions for mutations. No global state library unless it's needed.
9. Write commit messages in conventional-commit style (`feat:`, `fix:`, `test:`...).
10. When something in the export is ambiguous (for example the `extra` flag), handle it defensively and add it to `docs/OPEN_QUESTIONS.md` instead of guessing silently.
