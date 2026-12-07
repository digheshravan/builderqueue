# Handoff: BuilderQueue

State as of 2026-12-07. Phases 0–3 of `docs/ROADMAP.md` are done and committed on `main`. Next is **Phase 4: Reminders + sleep logic**. There is no git remote.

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
| `packages/core` (pure) | Export parser, static game data, lanes, picker options with gate checks, lane schedule, stat cards, `isInWindow`, slot matching on re-import, formatting |
| `packages/db` | Schema with RLS, atomic import, queue functions, `loadAccountPlan` |
| `apps/web` | Magic-link login, import, accounts, dashboard, queue picker with drag and drop, settings, data-version footer |
| `apps/worker` | Placeholder only (Phase 5) |

Not built: reminders, Telegram, loot forecast, full reconciliation, helpers strip, all-accounts view, busy window, per-lane reminder toggles, delete-my-data.

Not verified: drag and drop on a real touchscreen. Nothing is deployed; hosted Supabase setup is OPEN_QUESTIONS #21.

## Run it

Needs Node 22+, pnpm and Docker.

```bash
pnpm install
pnpm db:start      # local Supabase
pnpm db:migrate    # apply new migrations
pnpm dev           # http://localhost:3000
pnpm test          # 131 tests: core 91, db 28, web 12
pnpm typecheck
pnpm lint
```

- Web env is `apps/web/.env.local` (template: `.env.example`). Never commit it.
- Magic links arrive in Mailpit at http://127.0.0.1:54324.
- **DB tests skip silently when Supabase is down.** A run that skips the 28 db tests has not checked the database. CI runs without Supabase too (OPEN_QUESTIONS #20).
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

## Phase 4 notes

Regenerate pending reminders (CLAUDE.md rule 5) from all of these:

- the four actions in `apps/web/src/app/dashboard/actions.ts`
- `saveSettings` (every lane of every account) and `saveBuilderCount` in `apps/web/src/app/settings/actions.ts`
- `importAction` in `apps/web/src/app/import/actions.ts` (it has no marker comment)

The worker will need the same regeneration in Phase 5, so put it in `packages/db`.

- Extend `core/sleep.ts` without changing `isInWindow(epochSec, { start, end, timeZone })`. Database times arrive as `HH:MM:SS`.
- Take reminder times from `scheduleLane()` so the dashboard and Telegram agree.
- `loadAccountPlan()` leaves out helper lanes. For those, `finish_at` is the ready-again time and null means ready. A helper with no cooldown gets no reminder (OPEN_QUESTIONS #4).
- Deleting a queue item only nulls `reminders.queue_item_id`, so regeneration has to remove the stale reminder.
- The loot shortfall line is Phase 6. Leave room for it in `payload`.
- Per-lane-type warn toggles (F4, F10) have no columns. Decide whether they are in scope.

## Gaps in the docs to settle in Phases 4–5

These were found while writing this handoff and are not yet in OPEN_QUESTIONS.

1. **Snooze.** Reminders have a `snoozed` status, but the worker loop in ARCHITECTURE selects only `pending`. Either snooze moves `send_at` and stays `pending`, or the loop reads both.
2. **Snooze cap.** NOTIFICATIONS caps snoozes at 3. No column counts them.
3. **Regeneration and sent or snoozed rows.** Rule 5 deletes `pending` rows only. Regeneration must not re-send an event that was already sent, and must decide what happens to a snoozed one.
4. **Skip.** NOTIFICATIONS moves a skipped item to the bottom of the lane's queue, while `queue_items.status` also allows `skipped`. Nothing sets `started` or `skipped` yet.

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

## Start prompt for Phase 4

Start Codex in this folder (`builderqueue/`):

```bash
codex --profile plan -c model_reasoning_effort=high
```

```text
You're taking over BuilderQueue, a Clash of Clans upgrade queue with Telegram reminders. Phases 0-3 are done.

Read HANDOFF.md, CLAUDE.md, docs/ROADMAP.md and docs/OPEN_QUESTIONS.md. CLAUDE.md's rules apply to you.
Then re-read only what Phase 4 touches: PRD F4 and F5, the reminders table, sleep-aware planning and worker loop in docs/ARCHITECTURE.md, and docs/NOTIFICATIONS.md.

Before planning, run `pnpm db:start`, `pnpm db:migrate`, `pnpm test`, `pnpm typecheck` and `pnpm lint`, and tell me the results. Expect 131 tests with none skipped.

We're on Phase 4: Reminders + sleep logic. Deliver core/sleep.ts, core/reminders.ts and the regeneration hooks, with table-driven tests that include midnight-crossing windows and a DST timezone. No Telegram bot yet.

Plan first (15 bullets or fewer), including your proposal for each item under "Gaps in the docs" in HANDOFF.md. Wait for my OK, then build with tests.
End with: summary, test output, doc changes, an updated HANDOFF.md, and the prompt for Phase 5.
```

When you've agreed the plan, switch to the build model with `/model` (gpt-6.2-sol, high).
