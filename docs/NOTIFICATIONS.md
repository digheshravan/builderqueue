# Notifications

## Channel: Telegram bot (free)

Setup:
1. Message **@BotFather** → `/newbot` → pick a name. You get `TELEGRAM_BOT_TOKEN`.
2. `/setcommands` with:
   ```
   list - All lanes and timers
   next - Next 5 events
   loot - Update loot: /loot 14.2M 9.1M 210k
   accounts - Your accounts
   quiet - Pause or resume all alerts
   help - How this works
   ```
3. On the site: Settings → Connect Telegram → opens `t.me/<bot>?start=<one-time code>`. The bot saves `chat_id` against that user and replies "Connected".

Rules:
- Only users with a linked chat get messages. Unknown chats get one "link from the website" reply.
- Plain text with light Markdown. Numbers compact (21.5M, 980k). Times in the user's timezone, as `Mon 14 Dec, 08:49`.
- Prefix with the account nickname when the user has more than one account.

## Templates

**warn** (24h before)
```
[Main] Builder 3 frees tomorrow at Mon 14 Dec, 08:49
Next up: Inferno Tower L11 (12d 0h)
Cost 21.5M gold · forecast 14.0M · short 7.5M (~3.8M/day)
```
If nothing is queued: `Nothing queued for Builder 3. Pick one: <APP_URL>/a/<id>`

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

**After Snooze**: `⏰ Snoozed until 09:49`. Cap: 3 snoozes per reminder.

**After Skip**: the item goes back to the bottom of the lane's queue.

## Other free channels (optional, Phase 7)
- **Web Push** (service worker + VAPID keys): free. On iPhone it only works for sites added to the home screen.
- **ntfy.sh**: free, open-source push app. Just an HTTP POST to a topic, which can be self-hosted on the home server.
- **Discord webhook**: free, one URL, good for a friends server.
- **Email** as a last-resort fallback.

WhatsApp: the official Cloud API charges per template message. Unofficial libraries (whatsapp-web.js, Baileys) drive your personal WhatsApp account and risk getting the number banned. Don't use them.
