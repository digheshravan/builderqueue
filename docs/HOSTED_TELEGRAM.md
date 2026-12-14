# Telegram on the hosted site (no always-on machine)

On https://builderqueue.vercel.app the bot doesn't need a computer that stays on:

- **Messages and button presses**: Telegram sends each one to `/api/telegram/webhook` on Vercel.
- **Reminders**: a Supabase `pg_cron` job calls `/api/reminders/tick` once a minute. That route
  sends the reminders that are due, using the same code as the worker (`packages/telegram`).

Self-hosters don't need any of this: `pnpm worker` long-polls Telegram from their own computer.

## One bot, one mode

A Telegram bot either has a webhook or is polled, never both. Once the webhook is on:

- `pnpm worker` with the **same** bot token refuses to start and says why. Without that check,
  polling would silently delete the website's webhook.
- For local development, make a second bot with @BotFather and put its token in
  `apps/worker/.env` and its username in `apps/web/.env.local`.

## Switching the hosted site over

Do these in order. Paste every secret yourself; never into chat or a commit.

1. **Stop the worker** that serves the hosted bot (Ctrl-C, or `sudo systemctl stop
   builderqueue-worker` on the server).
2. **Make two secrets**, one per command, and keep them somewhere private for the next steps:
   ```bash
   openssl rand -hex 32
   ```
   One is the webhook secret, the other the reminder secret.
3. **Add them to Vercel** (Project → Settings → Environment Variables, Production):
   - `TELEGRAM_BOT_TOKEN`: the hosted bot's token from @BotFather
   - `TELEGRAM_WEBHOOK_SECRET`: the webhook secret
   - `REMINDER_CRON_SECRET`: the reminder secret
   - Optional: `UNKNOWN_DIGEST_EMAIL`, your account's email, for the daily list of unknown game IDs

   `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL` and `TELEGRAM_BOT_USERNAME` are already set.
4. **Deploy**: merge the pull request, or redeploy so the new variables load.
5. **Point Telegram at the site.** In `apps/worker/.env`, set `APP_URL=https://builderqueue.vercel.app`,
   the hosted bot's `TELEGRAM_BOT_TOKEN`, and `TELEGRAM_WEBHOOK_SECRET` (the same value as on
   Vercel). Then:
   ```bash
   pnpm telegram:webhook on
   ```
   It prints the webhook address. `pnpm telegram:webhook status` shows it again, with Telegram's
   last error if deliveries fail.
6. **Start the reminder schedule** in the hosted project's SQL editor (Supabase dashboard):
   - In a new query, run the `vault.create_secret(...)` line from step 2 of
     `docs/sql/reminder-cron.sql` with the reminder secret pasted in, then delete that query. The
     editor saves queries, so the secret must not stay in one.
   - Then run the whole file, which has no secret in it.
7. **Check it:**
   - In Telegram, send `/start` to the bot. It should answer within a few seconds.
   - Send `/test`, then press a button on the sample. It should say "Saved."
   - In the SQL editor, the queries at the end of `reminder-cron.sql` should show `succeeded`
     runs and `200` responses.

## Going back to the worker

```bash
pnpm telegram:webhook off
```

Then run `select cron.unschedule('builderqueue-reminders');` in the SQL editor and start the
worker again. Both can't serve the same bot at once.

## Costs and limits

- Vercel Hobby: about 1,440 short reminder calls a day, plus one call per Telegram message. That is
  well inside the free plan's function limits.
- Supabase free plan: `pg_cron` and `pg_net` are included. A free project is paused after a week
  with no activity. Real users keep it active; if nobody uses the site for a while, check the
  dashboard, because a paused project sends no reminders.
- Reminders go out within about a minute of their time, the same as with the worker.
