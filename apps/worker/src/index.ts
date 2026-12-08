import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@builderqueue/db";
import { createBot } from "./bot";
import { expireTelegramImports } from "./telegram-imports";
import { tick } from "./scheduler";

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
const stop = new AbortController();
function shutdown() {
  stop.abort();
  if (bot.isRunning()) void bot.stop();
}
process.once("SIGTERM", shutdown);
process.once("SIGINT", shutdown);
bot.catch(() => console.error("[worker] Telegram update failed"));
async function schedule() {
  while (!stop.signal.aborted) {
    const start = Date.now();
    try {
      await tick(client, bot.api, site.href, () => stop.signal.aborted);
      if (!stop.signal.aborted) await expireTelegramImports(client, bot.api, site.href);
    } catch {
      console.error("[worker] scheduler tick failed");
    }
    await delay(Math.max(0, 60000 - (Date.now() - start)), undefined, {
      signal: stop.signal,
    }).catch(() => {});
  }
}
async function run() {
  await bot.init();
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
