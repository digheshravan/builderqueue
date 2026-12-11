# Security review: 2026-12-11

Scope: the web app (`apps/web`), the worker and bot (`apps/worker`), the database (checked live on the hosted project `builder-queue`), secrets, dependencies and git history. The site is not deployed yet, so live headers and the hosted auth dashboard were not tested.

Goals: protect user data and privacy, and keep the site and reminders running 24/7.

## High: fix before deploying

### H1. Anyone with an account can flood the reminder queue

Signed-in users can write every column of `reminders` directly through the public Supabase API, using the anon key that ships to the browser plus their own login. RLS keeps them in their own rows, but nothing limits how many they add.

- **Attack:** make a free account and insert thousands of reminders that are already due, some with a broken payload. The worker claims 100 per tick. Broken ones fail and come back with backoff, and the attacker can also set `claim_token` and `lease_until`.
- **Impact:** real users' reminders are delayed for everyone (availability).
- **Fix:**
  - Revoke `insert`/`update` on `reminders` from `authenticated`. Reminders are already written by the server and by RPCs.
  - Cap pending reminders per account.
  - Have the worker cancel a reminder whose payload fails to parse, instead of retrying it.

### H2. Login, sign-up and email codes have no real per-attacker limit

- **Where the limits go wrong:** every auth call runs in a server action, so Supabase sees the server's IP (Vercel), not the visitor's. Supabase's per-IP limits, such as 30 sign-ins per 5 minutes, then cover all users together. One attacker can use up the shared limit and lock everyone out, or guess passwords spread across many emails.
- **No CAPTCHA:** an attacker can also request sign-up and reset codes for any email address. That drains the Brevo free quota (300 emails/day), and real users then stop getting their codes.
- **Fix:**
  - Add Cloudflare Turnstile (free) to sign-up, login, code sign-in and reset.
  - Add an app-side limit per visitor IP and per email, stored in a small table.

### H3. One user can fill the database

- **Where:** users can insert directly into `accounts` (with `raw_export`, which has no size check), `lanes`, `queue_items` and `loot`, with no per-user limits. The 1 MB export check only runs in the app, so a direct API call skips it.
- **Impact:** the free tier holds 500 MB (it's 12 MB now). Once it's full, the database turns read-only for everyone.
- **Fix:**
  - Revoke direct `insert` on `accounts` and `lanes`, since imports already go through RPCs.
  - Add a size limit on `raw_export` (1 MB).
  - Add per-user caps, for example 20 villages and 200 queued items per lane.

## Medium

### M1. No security headers
There is no Content-Security-Policy, so nothing blocks injected scripts. There is no `frame-ancestors`/`X-Frame-Options`, so another site can load this one in a hidden frame (clickjacking). `X-Content-Type-Options`, `Referrer-Policy` and `Permissions-Policy` are also missing.
- **Fix:** add them in `next.config.ts` `headers()`.

### M2. No backups
The free tier has no point-in-time restore and no backup you can download. A bad migration, a mistake, or a leaked service key could wipe data for good.
- **Fix:** a nightly encrypted `pg_dump` from the home server, keeping 14 days, plus one test restore.

### M3. The service role key is powerful and lives on the home server
This key skips all RLS. If the home server is compromised, every user's data is exposed.
- **Fix, on the server:** run the worker as its own user, make the env file mode 600, use SSH keys only, turn on the firewall and automatic security updates, and encrypt the disk.
- **Fix, longer term:** give the worker a narrower database role.

### M4. Reminders depend on one home server
A power or internet outage stops all reminders, and nobody is told.
- **Fix:**
  - Run it under systemd with `Restart=always`.
  - Add a heartbeat (for example healthchecks.io, free) that alerts you when the worker goes quiet.
  - Add a UPS if possible.

**Deployment note:** the Clash gateway listens only on 127.0.0.1, which is safe, but that means Vercel can't reach it. It needs a tunnel (for example Cloudflare Tunnel) that keeps the bearer secret, or profiles will always fall back to cached data.

### M5. Users can't delete their own account
They can delete villages and unlink Telegram, but their login, profile and email stay.
- **Fix:** add "Delete my account" in Settings. It deletes the auth user on the server, and the rest is removed by the existing `on delete cascade`.

### M6. Hosted auth settings to set before launch
In the Supabase dashboard:
- Set Site URL to the production domain.
- Allow only that domain as a redirect URL.
- Turn on "secure password change", so a stolen session can't change the password without a fresh code. It is `false` now.
- Keep refresh-token rotation on.

## Low

- **L1. Owner no-login mode:** it is off in production builds and `OWNER_EMAIL` is not set. But your dev server listens on the network (`172.30.x.x:3001`), so setting `OWNER_EMAIL` would sign in anyone on that network as you. **Fix:** also require the request host to be `localhost`.
- **L2. Functions anon can run:** `owns_account`, `owns_lane`, `lane_in_account` and `queue_item_in_account` are executable by `anon`. They're harmless, because they return false without a login, but `execute` should be revoked from `anon`.
- **L3. Own data can be nonsense:** direct writes let a user put any cost or duration into their own `queue_items` and `lanes`. It only affects themselves, and goes away with the H1 and H3 revokes.

## Already good (keep)

- RLS is on for all 12 tables, and no user can read or change another user's data. Service-only tables have no policies, so the API can't reach them.
- Privileged database functions check `auth.uid()` and use a fixed, empty `search_path`.
- The service role key is server-only (`server-only` import) and never sent to the browser.
- No secrets are in git or its history, and `.env*` is ignored. The earlier bot-token leak was rotated.
- Telegram:
  - link codes are random, stored hashed and expire after 10 minutes;
  - the bot answers private chats only;
  - button presses are checked against the owning chat;
  - messages are sent as plain text, so they can't inject formatting.
- The Clash gateway listens on loopback only and compares its secret in constant time. The API route caps the request body and allows only https or loopback targets.
- Imports are checked with zod and limited to 1 MB.
- Confirm links can only redirect to pages on this site.
- `pnpm audit --prod` reports no known vulnerabilities.

## Suggested fix order

1. H1, H3 and L2 together (one migration of revokes, limits and caps), plus the worker change to cancel unparseable reminders.
2. H2 (Turnstile and app-side rate limits).
3. M1 headers, M5 account deletion, L1 host check.
4. M6 dashboard settings, and on the server M2 backups, M3 hardening and M4 monitoring. These are partly manual steps for you.

## Fix status (2026-12-11)

| Item | Status |
|---|---|
| H1, H3, L2 | Done. Migration `20261211000400_lock_down_direct_writes.sql`, applied to hosted. Worker cancels unreadable reminders. |
| H2 | Done. Migration `20261211000500_auth_rate_limits.sql`, applied to hosted; `lib/auth-guard.ts` adds limits per visitor and per email, plus Turnstile. Turnstile keys are set locally; they still need adding on Vercel. |
| M1 | Done. Security headers and a content security policy in `apps/web/next.config.ts`. Scripts still allow `'unsafe-inline'`, because per-request nonces would turn off the static page shells. |
| M5 | Done. Settings → Delete account (type DELETE). Every table cascades from `auth.users`. |
| L1 | Done. Owner mode only answers requests to `localhost`, `127.0.0.1` or `[::1]`. The Host header comes from the client, so don't set `OWNER_EMAIL` on a shared network. |
| M6 | Done by the owner in the Supabase dashboard (2026-12-11): secure password change on, token rotation and email confirmation kept on. Site URL, redirect allow-list and higher sign-in rate limits wait for the Vercel address. |
| M2, M3, M4 | Ready to install. `deploy/` has hardened always-restart units, a nightly encrypted backup (`backup-db.sh` plus timer), and the worker pings `HEARTBEAT_URL`. Server steps are in `docs/SERVER_SETUP.md`. The restore hasn't been tested yet. |
