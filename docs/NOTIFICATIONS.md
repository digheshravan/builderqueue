# Notifications

## Channel: Telegram bot (free)

Setup:
1. Message **@BotFather** → `/newbot` → pick a name. You get `TELEGRAM_BOT_TOKEN`.
2. `/setcommands` with:
   ```
   list - All lanes and timers
   next - Next 5 events
   accounts - Your accounts
   loot - Update loot balances
   quiet - Pause or resume all alerts
   help - How this works
   ```
3. On the site: Settings → Connect Telegram → opens `t.me/<bot>?start=<one-time code>`. The bot saves `chat_id` against that user and replies "Connected".

Rules:
- Only users with a linked chat get messages. Unknown chats get one "link from the website" reply.
- Plain text with light Markdown. Numbers compact (21.5M, 980k). Times in the user's timezone, as `Mon 14 Dec, 08:49`.
- Prefix with the account nickname when the user has more than one account.

## Import a village from Telegram

Link your private chat in Settings. Copy the village export in Clash and paste it into the bot, or send a UTF-8 `.txt` or `.json` file up to 1 MB. Android users can paste the export into a text editor, save it as `village.txt`, and send it with **paperclip → File**. Use the document when your Telegram client refuses a long paste or changes its boundaries.

The bot collects split messages for 20 seconds after the last chunk. Send the export on its own. Recognized bot commands can still run during a paste. Unrelated plain text can make the export unreadable, since Telegram supplies no export identifier with each piece. The bot asks you before adding a new village. It accepts ten complete attempts per linked chat in a rolling hour.

After import, **Details** expands the change summary, and **Open site** opens that village. **Undo** can restore the prior import for ten minutes. It becomes unavailable if subsequent changes or deliveries would make restoration unsafe. The worker removes expired Undo buttons during its regular cleanup cycle.

## Templates

**warn** (24h before)
```
[Main] Builder 3 frees tomorrow at Mon 14 Dec, 08:49
Next up: Inferno Tower L11 (12d 0h)
Cost 21.5M gold
```
Warnings include the saved forecast. If loot is missing, Telegram prompts the user to set it with /loot or on the site. If nothing is queued: `Nothing queued for Builder 3. Pick one: <APP_URL>/dashboard/queue?lane=<lane-id>`

**free**
```
[Main] Builder 3 is free now
Start: Inferno Tower L11 (12d 0h, 21.5M gold)
[✅ Started] [⏰ Snooze 1h] [⏭ Skip] [🔁 Open]
```

**sleep_heads_up** (before bedtime)
```
[Main] Heads-up: Builder 5 frees at 03:10 while you sleep.
Next up: Eagle Artillery L7. I'll remind you at 07:45.
```

**helper**
```
[Main] Builder's Apprentice is ready. Assign it to your longest job.
```

**After Started**: edit the message to `✅ Started Inferno Tower L11, finishes Sat 26 Dec, 08:49`. The next queued item moves up and new reminders are planned.

**After Snooze**: `⏰ Snoozed until 09:49`. The worker atomically increments `snooze_count` (maximum 3), sets `status=snoozed`, and moves `send_at` to one hour after the press. Deduplicate the callback ID in the same transaction. A due snoozed row goes through normal delivery. Regeneration keeps an applicable snooze's deadline and refreshes its next-item details.

**After Skip**: move the current head to the bottom in queue order and keep its status `queued`. A one-item queue keeps its position. Regenerate the lane after the move. A confirmed start sets the item to `started`. Reject stale buttons if the lane or current queue head has changed.

## Run the worker

Use the same Supabase project for the website and worker. On the website, set `TELEGRAM_BOT_USERNAME` to the BotFather username without the @ sign. For local polling, put `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `TELEGRAM_BOT_TOKEN` and `APP_URL` in `apps/worker/.env`. Use a publicly reachable website URL for Telegram's Open site and queue buttons. Run `pnpm db:migrate` against the local stack and `pnpm worker` from the repo root. Run one long-polling process per bot token. Settings → Connect Telegram opens the bot. Press Start within ten minutes.

For the Ubuntu service, install Node 22+ and pnpm, check out the repo at `/opt/builderqueue`, and run `pnpm install --frozen-lockfile` there with development dependencies (the worker uses tsx). Apply the migrations to the intended hosted project before starting the service. Use a dedicated `builderqueue` system user with read access to the checkout. Put the four worker settings above in a root-owned, mode-0600 `/etc/builderqueue/worker.env`. Adjust the unit's node executable and checkout paths if your installation differs.

```bash
sudo install -m 0644 deploy/builderqueue-worker.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now builderqueue-worker
sudo systemctl status builderqueue-worker
journalctl -u builderqueue-worker -n 50
```

To smoke-test a deployment, link a test account from Settings, check /accounts and /next, and confirm a reminder opens the correct dashboard. Pause and resume with /quiet. Use a disposable queue to exercise Started, Skip and Snooze. The automated tests use local Supabase and a fake Telegram transport.

## Other free channels (optional, Phase 7)
- **Web Push** (service worker + VAPID keys): free. On iPhone it only works for sites added to the home screen.
- **ntfy.sh**: free, open-source push app. Just an HTTP POST to a topic, which can be self-hosted on the home server.
- **Discord webhook**: free, one URL, good for a friends server.
- **Email** as a last-resort fallback.

WhatsApp: the official Cloud API charges per template message. Unofficial libraries (whatsapp-web.js, Baileys) drive your personal WhatsApp account and risk getting the number banned. Don't use them.
