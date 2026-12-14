// Points the Telegram bot at the hosted website, or back to polling.
//   pnpm telegram:webhook on      send updates to APP_URL/api/telegram/webhook
//   pnpm telegram:webhook off     remove the webhook so `pnpm worker` can poll again
//   pnpm telegram:webhook status  show where updates go (never prints the token or secret)
// Reads TELEGRAM_BOT_TOKEN, APP_URL and TELEGRAM_WEBHOOK_SECRET from apps/worker/.env.
import { existsSync } from "node:fs";
import { Api } from "grammy";

if (existsSync(".env")) process.loadEnvFile(".env");
const setting = (name: string) => {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing ${name} in apps/worker/.env`);
    process.exit(1);
  }
  return value;
};

const api = new Api(setting("TELEGRAM_BOT_TOKEN"));
const mode = process.argv[2] ?? "status";

if (mode === "on") {
  const site = new URL(setting("APP_URL"));
  if (site.protocol !== "https:") {
    console.error("APP_URL must be the https address of the hosted website.");
    process.exit(1);
  }
  const secret = setting("TELEGRAM_WEBHOOK_SECRET");
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(secret)) {
    console.error("TELEGRAM_WEBHOOK_SECRET must be 32–256 letters, digits, _ or -.");
    process.exit(1);
  }
  await api.setWebhook(new URL("/api/telegram/webhook", site).href, {
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
    max_connections: 10,
  });
} else if (mode === "off") {
  await api.deleteWebhook();
} else if (mode !== "status") {
  console.error("Use: pnpm telegram:webhook on | off | status");
  process.exit(1);
}

const info = await api.getWebhookInfo();
console.log(
  info.url ? `Webhook: ${info.url}` : "No webhook: the bot is in polling mode (pnpm worker).",
);
console.log(`Waiting updates: ${info.pending_update_count}`);
if (info.last_error_message)
  console.log(
    `Last error: ${info.last_error_message} (${new Date((info.last_error_date ?? 0) * 1000).toISOString()})`,
  );
