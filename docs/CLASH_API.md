# Clash API gateway

The browser calls `GET /api/coc/players/%23PLAYER` for a village it owns. The web route verifies the Supabase session and village ownership before forwarding to the home worker over an authenticated endpoint. The worker checks ownership again and handles percent-encoding on its upstream request. The web route returns JSON 503 when Clash is unavailable, with a timestamped cached profile when one exists. Job timers still come from imports.

## Hosted site (no gateway machine)

The hosted site can call the Clash API itself, through RoyaleAPI's proxy (`https://cocproxy.royaleapi.dev`, documented at https://github.com/RoyaleAPI/cr-api-docs/blob/master/docs/proxy.md). Supercell keys only work from the IPs listed on them, and Vercel's IPs change, so the key lists the proxy's fixed IP instead. When `COC_API_TOKEN` is set on Vercel, the web route runs the same lookup code in-process (`packages/coc`) and ignores `COC_GATEWAY_URL`.

1. At https://developer.clashofclans.com, create a key whose only allowed IP is `45.79.218.79` (RoyaleAPI's proxy). Check their proxy doc above first in case the IP has changed.
2. On Vercel (Production), set `COC_API_TOKEN` to that key and `COC_API_BASE=https://cocproxy.royaleapi.dev/v1`. Redeploy.
3. Open a village on the site: its profile card appears, and a village still named by its tag takes the in-game name.

The proxy sees the key and the player tags looked up (public game data). Revoke the key in the developer portal if you stop using the proxy.

## Local

Use ignored files with owner-only permissions. In `apps/worker/.env.coc`, set `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `COC_API_TOKEN`, and `COC_INTERNAL_SECRET`. Generate a random shared secret with `openssl rand -hex 32`. In `apps/web/.env.local`, set the same `COC_INTERNAL_SECRET` and `COC_GATEWAY_URL=http://127.0.0.1:3021/internal/coc`. The Clash key belongs only in the worker environment. Start with:

```sh
pnpm db:migrate
pnpm --filter worker coc
```

In another terminal, use `pnpm dev`. Sign in and open the GET route for one of your imported tags.

## Home server and IP changes

Run the same gateway entry point on the home server alongside the Telegram worker. It binds to loopback. Use a private or authenticated TLS tunnel or a TLS reverse proxy to reach that listener from Vercel. Forward only `POST /internal/coc` to loopback port 3021, with the Authorization header intact. Set Vercel's `COC_GATEWAY_URL` to that HTTPS endpoint and `COC_INTERNAL_SECRET` to the worker's matching value. With this gateway setup, keep the Clash API key on the home server only (the proxy setup above is the alternative that puts it on Vercel). If using systemd, use the included gateway unit and configure its worker path, Node path and protected environment file for your host.

If Supercell refuses access after your ISP changes the home IP, determine the home server's current public IPv4 using the same network route the service uses. In the Supercell developer portal, create a replacement key with that IP, update the worker's protected `COC_API_TOKEN` setting, and restart the gateway. Verify an owned profile through the web route. Revoke the old key once the replacement works. A change to the home IP does not require changing the web credential or URL if the tunnel endpoint stays the same.

## Ownership verification

The authenticated POST on the same route accepts a JSON body with the transient in-game `token`. The worker limits each signed-in account owner to five verification attempts per minute and forwards the token to Supercell's verification endpoint. Only the verification timestamp is saved. A tag change clears it. Keep request headers and bodies out of reverse proxy logs.

The profile cache has a ten-minute freshness window and short refresh leases for simultaneous requests. A temporary failure leaves the last valid response intact. Unlinking the home gateway does not remove imported village data.
