# Architecture — BuilderQueue

## Overview

```
 Phone/laptop ──► Next.js web (Vercel) ──► Supabase Postgres + Auth
                                              ▲
 Telegram app ◄──► Worker (home server) ──────┘
                  ├─ scheduler: every 60 s, send due reminders
                  └─ grammY bot: long polling, commands + button callbacks
```

- All game logic sits in `packages/core` (pure functions). The web app and the worker both import it.
- The web app writes accounts, lanes, queue items and settings, then calls `regenerateReminders(accountId)` (a server action using core) to rebuild the `reminders` rows. Imports go through `importExport()` in `packages/db`, which validates with core and calls the `apply_import` RPC as the signed-in user.
- Auth: Supabase magic link (PKCE). Next.js 16 `proxy.ts` (formerly middleware) refreshes the session cookie and redirects signed-out users; pages still verify the user server-side (`requireUser()`).
- The worker only reads due reminders, sends them, and handles button presses (which call the same core functions and regenerate).

### Why these choices
- **Telegram instead of WhatsApp**: the Bot API is free with no message limits that matter here. It supports inline buttons and needs no business verification.
- **Long polling** works behind home NAT, so you don't need a domain or tunnel for the bot.
- **Firebase scheduled functions** need the paid Blaze plan, so we use Supabase plus a small worker instead.
- **Fallback if the home server is down**: the worker is a plain Node process, so it can also run on any free VM, or as a Supabase Edge Function triggered by `pg_cron` (Phase 7 option).

## Database (Supabase, RLS on every table)

The source of truth is `supabase/migrations/`. Notes from Phase 2:
- `profiles` and `accounts` use `user_id = auth.uid()`. `lanes`, `queue_items`, `loot` and `reminders` have no `user_id`, so their policies call `owns_account(account_id)` / `owns_lane(lane_id)` (security definer helpers).
- `lanes` has `unique (account_id, kind, slot)` so a re-import updates lanes in place and never orphans queue items.
- Users may update only the settings columns of `profiles`. `telegram_chat_id` and `telegram_link_code` are system-only (worker / a security-definer function in Phase 5). `anon` has no table access, including tables added later.
- A reminder's `lane_id` and `queue_item_id` must belong to the reminder's own account (checked in the RLS policy), because the worker trusts those IDs for its buttons.
- `apply_import(...)` is a security-invoker plpgsql function that creates or updates the account and upserts its lanes in one transaction (RLS still applies).
- `accounts.builder_count_manual` (Phase 3) marks a user-chosen count, so a re-import doesn't raise it again. Lanes are never deleted: `visibleLanes()` hides spare idle builder lanes.
- Phase 3 RPCs, all security invoker: `add_queue_item` (max 3 per lane, no more entries than copies; locks the account), `reorder_queue`, `set_builder_count` (creates missing idle lanes). The add action takes only lane, item and level from the browser and re-derives cost, duration and copies from the stored export.
- Helper lanes store the helper's ID in `current_item_id`, its level in `current_from_level`, and its ready-again time in `finish_at` (null = ready).

```sql
profiles (
  user_id uuid pk references auth.users,
  timezone text default 'Asia/Kolkata',
  sleep_start time default '00:30', sleep_end time default '07:30',
  wake_buffer_min int default 15,
  busy_start time null, busy_end time null,
  warn_hours int default 24,
  telegram_chat_id bigint null, telegram_link_code text null,
  quiet boolean default false
)

accounts (
  id uuid pk, user_id uuid, tag text, nickname text,
  th_level int, builder_count int, bb_builder_count int default 2,
  last_export_at timestamptz, raw_export jsonb,
  builder_count_manual boolean default false,
  unique(user_id, tag)
)

lanes (
  id uuid pk, account_id uuid, kind text check (kind in ('builder','lab','pet','bb_builder','helper')),
  slot int,                       -- display order
  current_item_id int null, current_from_level int null,
  finish_at timestamptz null,     -- null = idle
  flags jsonb default '{}'        -- {helper_recurrent, extra}
)

queue_items (
  id uuid pk, lane_id uuid, position int,
  item_id int, target_level int,
  resource text, cost bigint, duration_sec int,   -- copied from static data, user can override
  status text check (status in ('queued','started','skipped')) default 'queued',
  created_at timestamptz
)

loot (
  account_id uuid pk, gold bigint, elixir bigint, dark bigint,
  gold_rate bigint, elixir_rate bigint, dark_rate bigint,   -- per day
  storage_gold bigint null, storage_elixir bigint null, storage_dark bigint null,
  updated_at timestamptz
)

reminders (
  id uuid pk, account_id uuid, lane_id uuid null, queue_item_id uuid null,
  type text check (type in ('warn','free','sleep_heads_up','helper')),
  due_at timestamptz,     -- the real event time
  send_at timestamptz,    -- after sleep-aware shifting
  status text check (status in ('pending','sent','snoozed','cancelled')) default 'pending',
  sent_at timestamptz null, telegram_message_id bigint null,
  payload jsonb           -- prebuilt message fields
)
create index on reminders (status, send_at);
```

## Core modules (`packages/core/src`)

| Module | Main functions |
|---|---|
| `parse.ts` | `parseExport(json) → ParsedExport` (zod schema, normalised items with `finishAt`) |
| `staticData.ts` | `lookup(id)`, `nextLevel(id, lvl)`, `upgradeable(parsed, thLevel)` |
| `lanes.ts` | `buildLanes(parsed, builderCount) → Lane[]` |
| `reconcile.ts` | `keepSlots(previous, incoming)` (Phase 3: a running job keeps its lane on re-import); `reconcile(oldLanes, queue, parsed) → { lanes, queue, diff }` (Phase 6) |
| `queue.ts` | `queueOptions(parsed, data, laneKind, queued)`, `staleQueueIds`, `awakeAlternatives` |
| `schedule.ts` | `scheduleLane(lane, now)`, `dashboardStats(lanes, now)`, `visibleLanes` |
| `sleep.ts` | `isInWindow(t, window)` (Phase 3); `shiftFree(t)`, `shiftWarn(t)`, `nextWake(t)` (Phase 4) |
| `forecast.ts` | `forecast(loot, lanes, queue, now) → per-item {projected, status, shortfall, neededRate}` |
| `reminders.ts` | `planReminders(account, lanes, queue, loot, settings, now) → ReminderDraft[]` |
| `format.ts` | Telegram message text, durations ("4d 18h"), compact numbers ("21.5M") |

### Lane building
1. Collect running items (entries with `timer`) and group them by section → lane kind.
2. Sort home builder items by `finishAt` and number them Builder 1..n.
3. If `builder_count` > the number of running items, add idle lanes.
4. The lab, pet and Builder Base lanes are always present, idle when nothing runs.
5. Helper lanes come from `helpers[]` with `helper_cooldown`.

### Reconciliation (F7)
For each old lane with a current item, look for a new running item with the same `(item_id, from_level)`:
- If several match (duplicate buildings), pair them by the smallest `|old.finish_at − new.finish_at|`. A new finish that's earlier means boosted.
- Unmatched old lane: if its head queue item `(item_id, target_level − 1)` is among the unmatched new items → that's a started job. Otherwise the lane becomes idle (completed).
- Still-unmatched new items fill idle lanes in slot order.
- Return a `diff` for the UI: `completed[]`, `started[]`, `boosted[]`, `newUnplanned[]`.
- Property test: reconciling an export with itself is a no-op.

### Sleep-aware planning (F5)
```
free reminder at t:
  if inSleep(t): send_at = sleepEnd(t) + wakeBuffer
                 and add a sleep_heads_up at sleepStart(before t) − 15 min
  else send_at = t
warn reminder at w = t − warn_hours:
  if inSleep(w): send_at = sleepStart(before w) − 30 min
  if send_at <= now: send right away (only if t is still in the future)
helper reminder: same rule as free.
```
Handle windows that cross midnight (00:30–07:30 doesn't, but 23:00–07:00 does). Test DST-free and DST timezones.

### Loot forecast (F6)
Walk the queued items in order of expected start time (= lane free time for position 1, then the previous item's finish). For each resource, keep a running balance: `balance(t) = current + rate × days(now→t) − Σ earlier costs`. Status thresholds: green ≥ cost, amber ≥ 0.8 × cost, red otherwise. `neededRate = (cost − projected_without_rate) / days`.

## Worker loop
```
every 60s:
  rows = select * from reminders where status='pending' and send_at <= now() limit 100 for update skip locked
  for each: if profile.quiet or no chat id → skip (leave pending, re-check later) ; else send → status='sent'
```
Button callbacks: `started:<queueItemId>`, `snooze:<reminderId>`, `skip:<queueItemId>`. Each one updates the DB, calls core, regenerates reminders and edits the original message to show the result.

## Env

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server + worker only
TELEGRAM_BOT_TOKEN=               # from @BotFather
TELEGRAM_BOT_USERNAME=
APP_URL=https://<your-vercel-app>.vercel.app
```
