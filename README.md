# BuilderQueue

A personal upgrade queuer for Clash of Clans. Paste your in-game village export, see every builder, lab, pet house and Builder Base builder as a timeline lane, queue the *next* upgrade for each lane, and get free Telegram reminders:

- **24h before** a builder frees up → "farm this much loot for your next upgrade"
- **When it frees up** → "start X now" (with inline buttons: Started / Snooze / Skip)
- **Sleep-aware**: nothing lands at 3 a.m.; alerts shift to your wake time or the evening before
- **Loot forecast**: predicts whether you'll have the gold / elixir / dark elixir in time
- **Helper reminders**: Builder's Apprentice and Lab Assistant cooldowns
- **Multiple accounts**: one dashboard, many player tags

> Not affiliated with, endorsed, sponsored, or specifically approved by Supercell. Supercell is not responsible for it. Made under Supercell's Fan Content Policy (supercell.com/fan-content-policy).

## Docs

| File | What it covers |
|---|---|
| `CLAUDE.md` | Rules for the coding agent: stack, commands, conventions |
| `docs/PRD.md` | Features, user stories, acceptance criteria |
| `docs/ARCHITECTURE.md` | Stack, services, database schema, key algorithms |
| `docs/DATA_FORMAT.md` | The in-game export JSON, field by field |
| `docs/NOTIFICATIONS.md` | Telegram bot, message templates, sleep-aware rules |
| `docs/ROADMAP.md` | Build phases, with the model and effort to use for each |
| `PROMPT.md` | The kickoff prompt to paste into the coding agent |
| `tests/fixtures/sample-export.json` | A real export for tests |

## Getting the export in-game

Settings → More Settings → Data Export → Copy. Paste it into the site's import box.

## Quick start (local)

Needs Node 22+, pnpm and Docker (for the local Supabase stack).

```bash
pnpm install
pnpm db:start                  # local Supabase in Docker; prints URL and anon key
cp .env.example apps/web/.env.local   # paste the local URL + anon key
pnpm db:reset                  # apply all migrations to the local database
pnpm dev                       # web app on http://localhost:3000
pnpm test                      # vitest; DB tests run when local Supabase is up
```

Magic-link emails go to the local Mailpit inbox at http://127.0.0.1:54324.
Other scripts: `pnpm db:types` (regenerate DB types), `pnpm db:push` (apply migrations to a linked hosted project), `pnpm data:sync` (refresh static game data), `pnpm worker` (Phase 5).
