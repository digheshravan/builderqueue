# Handoff: BuilderQueue

State as of 2026-12-08. Phases 0–7 of `docs/ROADMAP.md` are implemented. Phase 7 is ready for review in the working tree. The public GitHub repository contains the Phase 0–6 snapshot.

## Read first

| File | For |
|---|---|
| `CLAUDE.md` | Stack and the 10 project rules. They apply to any coding agent, not only Claude |
| `docs/ROADMAP.md` | Phases. Its model column names Claude models; use the table below in Codex |
| `docs/OPEN_QUESTIONS.md` | Ambiguities and the current defensive choice for each |
| `docs/PRD.md`, `docs/ARCHITECTURE.md` | Only the sections the phase touches |
| `docs/NOTIFICATIONS.md` | Phases 4 and 5 |
| `apps/web/AGENTS.md` | Next.js 16.5 differs from older versions; read its bundled docs before web work |

## What works

| Area | Done |
|---|---|
| `packages/core` (pure) | Export parser, static game data, lanes, picker options with gate checks, lane schedule, stat cards, `isInWindow`, slot matching on re-import, sleep-aware reminder planner, formatting |
| `packages/db` | Schema with RLS, atomic import, queue functions, `loadAccountPlan`, revision-checked reminder regeneration |
| `apps/web` | Magic-link login, import, accounts, dashboard, queue picker with drag and drop, Telegram linking, settings with optional per-kind warnings, data-version footer |
| `apps/worker` | grammY private-chat linking, commands, buttons, leased delivery, dirty-lane repair and durable message edits |

Not built: fallback notifications, busy-window UI, delete-my-data.

Not verified: real Telegram delivery, a running Ubuntu service, and drag and drop on a real touchscreen. Nothing is deployed; hosted Supabase setup is OPEN_QUESTIONS #21.

## Run it

Needs Node 22+, pnpm and Docker.

```bash
pnpm install
pnpm db:start      # local Supabase
pnpm db:migrate    # apply new migrations
pnpm dev           # http://localhost:3000
pnpm test          # 177 tests across core, db, web and worker
pnpm typecheck
pnpm lint
```

- Web env is `apps/web/.env.local` (template: `.env.example`). Never commit it.
- Magic links arrive in Mailpit at http://127.0.0.1:54324.
- **DB tests skip silently when Supabase is down.** Both DB and worker integration suites need the local stack. CI runs without Supabase too (OPEN_QUESTIONS #20).
- After a schema change: new file in `supabase/migrations/`, `pnpm db:migrate`, `pnpm db:types`.
- Don't run Prettier over `supabase/`; it reformats `config.jsonc`.

## Conventions in the code

- Game logic goes in `packages/core`; pass `now` in. Database access that web and worker share goes in `packages/db` and takes a Supabase client as an argument.
- Mutations are server actions: `requireUser()`, then a zod schema (queue and settings schemas are in `apps/web/src/lib/schemas.ts`), then the database call.
- Database functions that act for a user are `security invoker`, so RLS applies. The few ownership helpers are `security definer`.
- Session or clock reads sit behind `<Suspense>`. Use `requestNow()` from `apps/web/src/lib/now.ts`.
- Client components that need formatting import `@builderqueue/core/format`; the package root pulls in the static data.
- Times are UTC in storage. The user's timezone is only for display and sleep-window math.
- Conventional commits, one per logical step.

## Phase 4 handoff

`packages/core/src/reminders.ts` plans warnings, ready messages, and pre-sleep heads-ups from confirmed jobs and helper cooldowns. The database stores actionable next-item fields or null. The worker resolves game IDs with static data and fetches the current account nickname. Phase 6 adds loot forecasts.

`packages/db/src/reminders.ts` exposes `regenerateReminders(client, {laneId | accountId | userId}, now?)` (pass one scope key). The queue and import mutations, builder-count save and profile settings save regenerate their affected lanes. A revision check rejects stale snapshots. A failed refresh after a committed mutation leaves durable dirty lanes. Saving settings retries them. The worker repairs dirty lanes before claiming deliveries. Existing accounts get dirty lanes on migration; saving settings seeds their reminders now.

Migration `20261207000400_reminders.sql` adds event identity, revision tracking, the replacement RPC, snooze counts and warning preferences. Read OPEN_QUESTIONS 28–31 for approved decisions on snooze, skip, history and DST. The Phase 5 implementation consumes these rows.

Verification used local Supabase, the full Vitest suite, typecheck and lint. The baseline was 131 tests with zero skips. Phase 4 adds 18 tests. The final run passed all 149 tests across 14 files with zero skips in 1.76 seconds. Typecheck and lint passed, and local migrations were current. The web settings and recovery messages have automated coverage of the underlying logic; manual browser and Telegram delivery checks remain outstanding.

## Phase 5 handoff

`apps/worker/src` contains long polling, message rendering, callbacks and the scheduler. Settings uses a signed-in RPC to issue one-time Telegram links. The delivery and callback migrations follow the Phase 4 migration. A queue trigger also supports cascaded Auth deletion during test-user cleanup. Use `docs/NOTIFICATIONS.md` for local startup, BotFather commands, the systemd unit and deployment smoke checks.

Phase 5 verification: local migrations current; 156 tests passed across 15 files, zero skipped, in 3.13 seconds. Typecheck and lint passed. Seven worker scenarios used real local Supabase and fake Telegram calls. Live delivery and Ubuntu service startup remain deployment checks.

The worker retries after a crash. Telegram can receive a duplicate when a send succeeds immediately before the worker loses its database acknowledgement. Button mutations validate the actual delivered message and current queue head. Edits have durable receipts. Phase 6 can extend the reminder payload and attach loot updates to the existing lane regeneration path.

## Model and effort in Codex

Your profiles in `~/.codex/` are `plan` (gpt-6.2-astra, low), `build` (gpt-6.2-sol, medium) and `chore` (gpt-6-luna, low). Raise effort per phase:

| Phase | Plan | Build | Review at the end |
|---|---|---|---|
| 4 Reminders + sleep | gpt-6.2-astra, high | gpt-6.2-sol, high | gpt-6.2-astra, medium |
| 5 Telegram worker | gpt-6.2-astra, medium | gpt-6.2-sol, medium | gpt-6.2-astra, high (service-role key) |
| 6 Loot + reconciliation | gpt-6.2-astra, high | gpt-6.2-astra, high | gpt-6.2-astra, high, fresh session |
| 7 Polish | gpt-6.2-sol, medium | gpt-6.2-sol, medium | gpt-6.2-sol, medium |
| Small fixes, copy, renames | not needed | gpt-6-luna, low | not needed |

Keep `xhigh` for a bug that survives two attempts. Don't default to `max` or `ultra`. One fresh session per phase.

These are judgment calls from the difficulty of each phase, not benchmarks on this project.

## Phase 6 handoff

The dashboard and Telegram warnings use account-wide forecasts for gold, elixir and dark elixir. Estimates use user-reported balances and rates. Re-imports commit queue starts and lane changes together and report completed, started, boosted and unplanned jobs. The warning payload uses one core schema. The one-off backfill marks existing pending warning lanes for regeneration before delivery.

Local Supabase verification passed 174 tests across 18 files with zero skipped in 3.43 seconds. Typecheck and lint passed. Telegram verification used the fake transport.

## Phase 7 handoff

The dashboard includes a helpers strip and an All accounts view. The header dashboard menu links to the combined lane list and each owned account. The combined list orders lanes by availability and links to their queues. Dashboard and import errors offer a retry. Missing queue lanes link to All accounts.

Migration `20261208000000_disconnect_telegram.sql` lets signed-in users clear their own Telegram link in Settings. The worker checks the chat link again before sending a claimed reminder. Browser-based notification fallback remains a follow-up.

Local Supabase verification passed 177 tests across 19 files with zero skips. Typecheck and lint passed. Browser smoke verification used two disposable accounts and covered helper countdowns, missing cooldowns, the header menu, the combined lane list, queue links and the missing-lane recovery page at phone width. Earlier live Telegram verification accepted one warning with a zero projected balance and a 130,000 gold shortfall.
