import { secretMatches } from "@/lib/shared-secret";
import { hostedBot } from "@/lib/telegram";
import { telegramWebhookHandler } from "@/lib/telegram-webhook";

// Telegram posts each bot message and button press here once `pnpm telegram:webhook on` has
// registered this URL with the shared secret.
export const maxDuration = 30;

let handler: ((request: Request) => Promise<Response>) | null = null;

export async function POST(request: Request) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secretMatches(request.headers.get("x-telegram-bot-api-secret-token"), secret))
    return new Response(null, { status: 401 });
  const bot = hostedBot();
  if (!bot) return new Response(null, { status: 503 });
  handler ??= telegramWebhookHandler(bot, secret);
  return handler(request);
}
