import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { GrammyError } from "grammy";
import type { Database } from "@builderqueue/db";
import { createBot, sendUnknownDigest, tick } from "@builderqueue/telegram";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing worker setting ${name}`);
  return value;
}
if (existsSync(".env")) process.loadEnvFile(".env");
const site = new URL(required("APP_URL"));
if (!["http:", "https:"].includes(site.protocol)) throw Error("APP_URL must be an HTTP(S) URL");
const client = createClient<Database>(
  required("NEXT_PUBLIC_SUPABASE_URL"),
  required("SUPABASE_SERVICE_ROLE_KEY"),
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const bot = createBot(required("TELEGRAM_BOT_TOKEN"), client, site.href);
// Optional: the owner's account email. Enables the daily digest of unknown item IDs.
const ownerEmail = process.env.OWNER_EMAIL || null;
let digestCheckedAt = 0;
// Optional: a check-in URL (for example healthchecks.io) that alerts the owner when the worker goes
// quiet. Pinged after a scheduler tick that worked, at most every 5 minutes.
const heartbeatUrl = process.env.HEARTBEAT_URL || null;
if (heartbeatUrl && new URL(heartbeatUrl).protocol !== "https:")
  throw Error("HEARTBEAT_URL must be an https URL");
let heartbeatAt = 0;
function heartbeat() {
  if (!heartbeatUrl || Date.now() - heartbeatAt < 300_000) return;
  heartbeatAt = Date.now();
  void fetch(heartbeatUrl, { signal: AbortSignal.timeout(10_000) }).catch(() =>
    console.warn("[worker] heartbeat ping failed"),
  );
}
const stop = new AbortController();
function shutdown() {
  stop.abort();
  if (bot.isRunning()) void bot.stop();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
// Telegram's error description is safe to log (no token or message body).
bot.catch((err) =>
  console.error(
    "[worker] Telegram update failed:",
    err.error instanceof GrammyError ? err.error.description : "unexpected error",
  ),
);
async function schedule() {
  while (!stop.signal.aborted) {
    const start = Date.now();
    try {
      await tick(client, bot.api, site.href, () => stop.signal.aborted);
      heartbeat();
    } catch {
      console.error("[worker] scheduler tick failed");
    }
    // Check hourly; sendUnknownDigest itself sends at most once a day.
    if (ownerEmail && Date.now() - digestCheckedAt >= 3600_000) {
      digestCheckedAt = Date.now();
      await sendUnknownDigest(client, bot.api, ownerEmail, new Date()).catch(() =>
        console.error("[worker] unknown-item digest failed"),
      );
    }
    await delay(Math.max(0, 60000 - (Date.now() - start)), undefined, {
      signal: stop.signal,
    }).catch(() => {});
  }
}
async function run() {
  await bot.init();
  // Polling would delete the hosted website's webhook (grammY's start() calls deleteWebhook),
  // silently cutting off every hosted user. A bot that has a webhook belongs to the website.
  const { url } = await bot.api.getWebhookInfo();
  if (url) {
    console.error(
      `[worker] This bot is served by a website webhook (${new URL(url).host}), so the worker won't poll it.\n` +
        "[worker] Use a separate bot from @BotFather for local runs, or remove the webhook with: pnpm telegram:webhook off",
    );
    process.exitCode = 1;
    return;
  }
  if (!stop.signal.aborted) {
    const scheduler = schedule();
    try {
      await bot.start({ allowed_updates: ["message", "callback_query"] });
    } finally {
      stop.abort();
      await scheduler;
    }
  }
}
await run().catch(() => {
  console.error(
    "[worker] Telegram polling stopped unexpectedly. Check bot configuration and network access.",
  );
  process.exitCode = 1;
});
