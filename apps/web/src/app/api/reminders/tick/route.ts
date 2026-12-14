import { sendUnknownDigest, tick } from "@builderqueue/telegram";
import { appUrl } from "@/lib/env";
import { bearerToken, secretMatches } from "@/lib/shared-secret";
import { createAdminClient } from "@/lib/supabase/admin";
import { hostedBot } from "@/lib/telegram";

// Called once a minute by the Supabase pg_cron job in docs/sql/reminder-cron.sql. Sends the
// reminders that are due and updates pressed-button receipts. Deliveries are leased in the
// database, so an overlapping or retried call can't send a reminder twice.
export const maxDuration = 60;
const BUDGET_MS = 45_000;

export async function POST(request: Request) {
  if (
    !secretMatches(
      bearerToken(request.headers.get("authorization")),
      process.env.REMINDER_CRON_SECRET,
    )
  )
    return new Response(null, { status: 401 });
  const bot = hostedBot();
  const client = createAdminClient();
  if (!bot || !client) return new Response(null, { status: 503 });

  const started = Date.now();
  const stopping = () => Date.now() - started > BUDGET_MS;
  try {
    await tick(client, bot.api, appUrl(), stopping);
  } catch {
    console.error("[reminders] tick failed");
    return Response.json({ ok: false }, { status: 500 });
  }
  // Optional: the owner's email for the daily list of unknown game IDs. Checked hourly; the
  // digest itself goes out at most once a day.
  const digestEmail = process.env.UNKNOWN_DIGEST_EMAIL;
  if (digestEmail && new Date().getUTCMinutes() === 0)
    await sendUnknownDigest(client, bot.api, digestEmail, new Date()).catch(() =>
      console.error("[reminders] unknown-item digest failed"),
    );
  return Response.json({ ok: true, ms: Date.now() - started });
}
