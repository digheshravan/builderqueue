import "server-only";
import { createBot } from "@builderqueue/telegram";
import { createAdminClient } from "./supabase/admin";
import { appUrl } from "./env";

let cached: ReturnType<typeof createBot> | null = null;

/**
 * The hosted bot, served by the Telegram webhook route and used by the reminder route to send
 * messages. null until TELEGRAM_BOT_TOKEN and SUPABASE_SERVICE_ROLE_KEY are set.
 */
export function hostedBot() {
  if (cached) return cached;
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const client = createAdminClient();
  if (!token || !client) return null;
  cached = createBot(token, client, appUrl());
  return cached;
}
