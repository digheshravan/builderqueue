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
- Auth: Supabase email + password, with emailed 6-digit codes (owner decision 2026-12-11, OPEN_QUESTIONS #45). `/login/signup` takes email, password and confirm password (`signUp`); "Confirm email" is on, so the account can't sign in until the one-time code from the confirmation email is entered (`verifyOtp` type `signup`). `/login` offers two methods: password (`signInWithPassword`; an unconfirmed account is sent to the code step) or an emailed sign-in code (`signInWithOtp` with `shouldCreateUser: false`, so it never creates accounts). `/login/reset` emails a reset code (`resetPasswordForEmail`, `verifyOtp` type `recovery`), then asks for the new password twice (`updateUser`), signs out and returns to `/login`. Passwords: 8–72 characters with letters and numbers, checked by zod (`lib/auth-schemas.ts`) and by Supabase. Forms answer the same way whether or not an email has an account. Templates: `supabase/templates/otp.html` (sign-in), `confirm.html` (sign-up), `reset.html` (reset); all expire in 10 minutes. Next.js 16 `proxy.ts` (formerly middleware) refreshes the session cookie and redirects signed-out users; pages still verify the user server-side (`requireUser()`).
- Personal data: the email lives only in Supabase's `auth.users` (no app table copies it); passwords are stored as bcrypt hashes by Supabase Auth and are never seen by the app. The database disk and backups are encrypted at rest by Supabase and all connections use TLS. RLS limits every table to its owner.
- The worker only reads due reminders, sends them, and handles button presses (which call the same core functions and regenerate).

### Why these choices
- **Telegram instead of WhatsApp**: the Bot API is free with no message limits that matter here. It supports inline buttons and needs no business verification.
- **Long polling** works behind home NAT, so you don't need a domain or tunnel for the bot.
- **Firebase scheduled functions** need the paid Blaze plan, so we use Supabase plus a small worker instead.
- **Hosted site (current)**: the bot runs as a Telegram webhook on Vercel and Supabase `pg_cron` calls the reminder route every minute, so the hosted site needs no home server. See `HOSTED_TELEGRAM.md`. The worker below is for self-hosting.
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
  wake_buffer_min int default 15, warn_kinds text[] default '{}',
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
  occurrence text, snooze_count int default 0, -- 0 through 3
  unique (lane_id, occurrence, type),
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

The website uses the shared import service (Telegram import was removed on 2026-12-10) to validate the export and precompute the reconciled lane, queue and reminder plan. The commit RPC checks ownership, the Telegram link when applicable, the export timestamp, current settings and lane revisions under lock. It writes the account, queue, reminders and Undo snapshot in one transaction. Pending warnings and free alerts for obsolete occurrences are cancelled in that same transaction. It returns a retryable busy response while a reminder lease is active.

Undo compares the current account with the committed after-state before restoring account import metadata and prior lane, queue and reminder rows. Lane revisions remain monotonic to reject stale writes. The worker purges ten-minute snapshots and confirmation payloads. Telegram receipts keep compact change details for the Details button.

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
Sleep membership uses local wall time with an inclusive start and exclusive end. Equal endpoints disable the window. A missing DST boundary resolves to the first valid instant after the gap. In a repeated hour, shifts use the earliest start and latest end. Missed heads-ups are dropped. If a finish has already elapsed, regeneration can refresh an outstanding free or helper delivery for that occurrence. It does not create a new alert from an expired export.

The core planner uses the confirmed finish and the first queued item from `scheduleLane()`. Jobs projected further down the queue get reminders once confirmed. The payload contains lane kind and slot, current item ID, real finish, shifted ready-message time, and next-item details (null for an empty queue). Builders get warnings by default. Lab, pet and Builder Base warnings use the profile's `warn_kinds` setting.

Queue, lane, builder-count and settings mutations mark affected lanes dirty and advance their revision in the same transaction. Import, queue and builder-count DB helpers and the settings action call shared regeneration after commit. The security-invoker replacement RPC locks the lane and checks that revision. A stale read retries with fresh inputs. Each replacement removes stale pending rows, preserves sent rows, refreshes applicable snooze payloads while retaining their IDs and deadlines, and cancels obsolete snoozes. A lane plus current item/level, finish instant and reminder type identifies the occurrence. A changed queue head therefore cannot resend the event. A failed post-commit refresh leaves the lane dirty. Saving settings retries across all owned accounts.

### Loot forecast (F6)
Walk the queued items in order of expected start time (= lane free time for position 1, then the previous item's finish). For each resource, keep a running balance: `balance(t) = current + rate × days(now→t) − Σ earlier costs`. Status thresholds: green ≥ cost, amber ≥ 0.8 × cost, red otherwise. `neededRate = (cost − projected_without_rate) / days`.

Core saves the warning's forecast in the shared reminder payload. The Telegram formatter reads that snapshot. Account-wide invalidation covers loot and queue changes. The backfill migration marks lanes with pending warnings dirty so the worker rebuilds them through the same planner before delivery.

## Worker loop
```
every 60s:
  refresh dirty lanes with regenerateReminders(client, { laneId })
  claim up to 100 due pending or snoozed rows on clean lanes, earliest send_at first
  filter out quiet or unlinked profiles before limiting the batch
  coordinate claims across workers and only mark sent after Telegram confirms delivery
```
All three buttons carry the delivered reminder ID. The callback transaction checks the linked private chat, message ID, recorded occurrence and current queue head. It records one result per delivered message. Telegram retries and double taps can repeat the acknowledgement or edit without repeating the mutation. A pending edit receipt survives a worker restart.

The worker takes one two-minute lease at a time with `FOR UPDATE SKIP LOCKED` and processes up to 100 reminders per tick. Before sending it verifies the claim token, clean lane, linked chat and quiet setting again. A concurrent refresh defers replacement while the lease is active. After a confirmed send, the worker records the Telegram message ID against that claim. Failed sends back off from 30 seconds to one hour and respect longer Telegram retry intervals. A crash after Telegram accepts the send but before the database records success can produce a duplicate after lease expiry.

Settings issues a random token valid for ten minutes and stores its SHA-256 digest. The worker consumes it once and binds a unique private chat. Only a service-role client can consume a link, claim work or apply a button. Worker tests scope claims to their throwaway owner so a local test run can coexist with linked developer accounts.

## Env

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=        # server + worker only
TELEGRAM_BOT_TOKEN=               # from @BotFather
TELEGRAM_BOT_USERNAME=
APP_URL=https://<your-vercel-app>.vercel.app
```

## Production email (sign-up, sign-in and reset codes)

Locally, emails go to the Mailpit inbox at http://127.0.0.1:54324 and never leave the machine. On the hosted Supabase project:

1. **Sender (required).** Supabase's built-in email sender allows only 2 emails an hour, only to the project team, and doesn't allow editing templates, so the code emails below can't be set without it. Under Authentication → Emails → SMTP Settings, connect a provider (Resend, Postmark, Amazon SES or Brevo all have free tiers). Use a sender address on a domain you own, and add the provider's SPF/DKIM DNS records so codes don't land in spam.
2. **Templates.** Under Authentication → Emails → Templates: "Magic link" = `supabase/templates/otp.html` (subject "Your BuilderQueue sign-in code"), "Confirm signup" = `confirm.html` ("Confirm your BuilderQueue email"), "Reset password" = `reset.html` ("Your BuilderQueue password reset code"). Each must contain `{{ .Token }}`; the default templates send a link, which these pages can't use.
3. **Email settings.** Under Authentication → Sign In / Providers → Email: Confirm email on, OTP length 6, OTP expiry 600 seconds, minimum password length 8, password requirement "letters and digits".
4. **Rate limits.** Under Authentication → Rate Limits, raise "emails sent per hour" to what your SMTP plan allows.
5. **URLs.** Set Site URL to the production domain (it appears in some Supabase emails).

