# PRD — BuilderQueue

## Problem

Clash of Clans upgrades at high Town Hall levels take 7–14 days. The game won't let you queue the next upgrade for a busy builder, so builders sit idle and you don't have the loot ready when they free up. Existing trackers (Clash Ninja, Clash Max, Clashboard) track timers and plan, but none of them ties the *next upgrade* to a *specific builder* and warns you a day ahead with the loot you need, on a messaging app.

## Users

The primary user is the owner (one person, several accounts). The design should still work for a small group of friends later: multi-user from day one via Supabase auth.

## Features

### F1. Import export (MVP)
- Paste the in-game JSON export into a textarea, or upload a `.json` / `.txt` file.
- Parse and validate it. Show a summary: player tag, Town Hall level, export time, the number of busy builders, and lab / pet / Builder Base status.
- If the tag already exists for this user, run **reconciliation** (F7). Otherwise create a new account.

**Acceptance:** importing `tests/fixtures/sample-export.json` gives 7 busy home builders, finishing (IST) Sat 12 Dec 08:17, Sat 12 Dec 23:39, Mon 14 Dec 08:49, Tue 15 Dec 18:37, Wed 16 Dec 12:54, Fri 18 Dec 13:57 and Sat 19 Dec 18:20; a lab job finishing Thu 10 Dec 02:52; a pet job finishing Tue 8 Dec 11:45; and a Builder Base job finishing Tue 8 Dec 07:46.

### F2. Lanes dashboard (MVP)
- One row ("lane") per builder, plus Laboratory, Pet House, Builder Base builders and helpers.
- Each lane shows the current job (name, level from → to, time left, finish time in local time) and then its queued jobs on a 14-day timeline.
- Idle lanes are highlighted ("Builder free now").
- Stat cards: time until the next builder is free, queued/total lanes, total loot needed in the visible window, idle builder-hours this week.
- Builder count: auto-detected from the busy items. The user can set the total builder count in settings so idle lanes show up.

### F3. Queue next upgrades (MVP)
- "Queue next" on any lane opens a picker listing the account's buildings, heroes or research that can be upgraded at the current Town Hall level, sorted by duration. It shows cost, resource and duration.
- 1–3 queued items per lane, reorderable with drag and drop.
- An item can't be queued in two lanes at once. Two copies of the same building count as separate items.
- The picker shows when the item would finish (lane free time + duration) and flags finishes that land in the sleep window (F5).

### F4. Reminders over Telegram (MVP)
- Connect Telegram: a deep link `t.me/<bot>?start=<code>` links the chat to the user.
- For every lane with a finish time:
  - **Warn** reminder `warn_hours` (default 24) before it frees, showing the next queued item and the loot shortfall from F6.
  - **Free** reminder when it frees, showing what to start.
- Inline buttons on the free reminder: ✅ Started, ⏰ Snooze 1h, ⏭ Skip, 🔁 Open site.
- Bot commands: `/list` (all lanes for all accounts), `/next` (the next 5 events), `/accounts`, `/quiet` (toggle all alerts), `/help`.
- Lab, pet house and Builder Base lanes get a free reminder only. The warn reminder for them is optional in settings.

### F5. Sleep-aware alerts
- Settings: sleep start, sleep end (default 00:30–07:30) and wake buffer (default 15 min), in the user's timezone.
- If a free reminder falls inside the sleep window → send it at sleep end + buffer, *and* send a heads-up before sleep start that evening ("Builder 3 frees at 03:10 while you sleep; next up is Inferno L11").
- If a warn reminder falls inside the sleep window → move it **earlier**, to sleep start − 30 min.
- In the queue picker, flag items whose finish time would land in the sleep window and suggest the closest alternatives that wouldn't.
- Optional "busy window" (for example 08:00–16:00 college): a softer flag only, no shifting.

### F6. Loot forecast
- The export has no resource amounts, so the user enters current gold, elixir and dark elixir, plus an estimated farming rate per day for each. Show a "last updated" time. Telegram `/loot 14.2M 9.1M 210k` updates it.
- For each queued item, project the balance at its expected start:
  `projected = current + rate × days_until_start − cost of every earlier queued item that uses the same resource`.
- Status: green (≥ cost), amber (within 20% of cost), red (short). Show the shortfall amount and "farm ~X/day to make it".
- The warn reminder includes the shortfall.
- Optional storage-cap check: warn if a single cost is larger than storage capacity (manual capacity input in v1).

### F7. Re-sync and reconciliation
- Pasting a newer export for the same tag:
  - Lanes whose job still runs → update `finish_at` (it may have been boosted or shortened by a book).
  - Lanes whose job is gone and whose head queue item is now running → mark that queue item `started`, move it into the lane as the current job, and shift the queue up.
  - Lanes whose job is gone with nothing new → mark the lane idle.
  - New running jobs that match no lane → assign them to idle lanes.
- Show a diff summary ("3 completed, 2 started, 1 boosted"). Never silently drop queued items.

### F8. Helper reminders
- From `helpers[].helper_cooldown`: remind when the Builder's Apprentice / Lab Assistant (and any other helper) is ready to assign again. These are sleep-aware.
- Show a small helpers strip on the dashboard with countdowns.

### F9. Multiple accounts
- One user can have many accounts, keyed by player tag. Each has a nickname you can edit.
- Account switcher in the header, plus an "All accounts" view that merges the next-free list, sorted by time.
- Telegram messages are prefixed with the account nickname.

### F10. Settings
- Timezone, sleep window, wake buffer, warn hours, per-lane-type reminder toggles, builder count per account, connect/disconnect Telegram, delete account and data.

## Out of scope (v1)
- Reading game data automatically (Supercell's official API has no timers). Pasting the export is the input.
- Optimal auto-planning like Clash Max. Maybe later as a "suggest" button.
- Clan Capital.
- Payment of any kind.

## Non-functional
- Mobile-first layout (most use is on a phone right after playing).
- Reminders arrive within 2 minutes of `send_at`.
- Works on free tiers only.
