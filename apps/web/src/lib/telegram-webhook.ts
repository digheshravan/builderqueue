import { GrammyError, webhookCallback, type Bot } from "grammy";
import { secretMatches } from "./shared-secret";

/**
 * Turns the bot into a handler for Telegram's webhook POSTs. Only requests carrying the secret
 * registered with setWebhook are processed; anything else gets 401 before the bot sees it.
 */
export function telegramWebhookHandler(bot: Bot, secret: string | undefined) {
  bot.catch((err) =>
    console.error(
      "[telegram] update failed:",
      err.error instanceof GrammyError ? err.error.description : "unexpected error",
    ),
  );
  const handle = webhookCallback(bot, "std/http", {
    secretToken: secret,
    // Answer Telegram before its own timeout so it doesn't resend the same update.
    timeoutMilliseconds: 25_000,
    onTimeout: "return",
  });
  return (request: Request) =>
    secretMatches(request.headers.get("x-telegram-bot-api-secret-token"), secret)
      ? handle(request)
      : Promise.resolve(new Response(null, { status: 401 }));
}
