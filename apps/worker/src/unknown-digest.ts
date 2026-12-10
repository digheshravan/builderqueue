import { GrammyError } from "grammy";
import type { Client, Transport } from "./scheduler";

/** At most one digest per day; new IDs wait for the next one. */
export const DIGEST_INTERVAL_SEC = 24 * 3600;
const MAX_LISTED = 30;

export interface UnknownRow {
  item_id: number;
  section: string;
  first_seen_at: string;
  seen_count: number;
}

export function renderUnknownDigest(rows: UnknownRow[], total = rows.length): string {
  const lines = rows.map(
    (r) =>
      `• ${r.section} ${r.item_id}: seen in ${r.seen_count} import${r.seen_count === 1 ? "" : "s"} since ${r.first_seen_at.slice(0, 10)}`,
  );
  if (total > rows.length) lines.push(`…and ${total - rows.length} more`);
  return [
    `🆕 ${total} new unknown item ID${total === 1 ? "" : "s"} in imports`,
    "",
    ...lines,
    "",
    "They show as Unknown until the static data names them. The daily data-sync PR picks them up.",
  ].join("\n");
}

/**
 * Sends the owner one Telegram message listing unknown item IDs not reported before, then marks
 * them reported. Does nothing when a digest went out in the last day, nothing is new, or the
 * owner (by email) has no linked Telegram chat. A failed send leaves rows unreported for retry.
 * Returns the number of IDs reported.
 */
export async function sendUnknownDigest(
  client: Client,
  api: Pick<Transport, "sendMessage">,
  ownerEmail: string,
  now: Date,
): Promise<number> {
  const since = new Date(now.getTime() - DIGEST_INTERVAL_SEC * 1000).toISOString();
  const { count: recent } = await client
    .from("unknown_items")
    .select("item_id", { count: "exact", head: true })
    .gt("notified_at", since)
    .throwOnError();
  if (recent) return 0;

  const { data: rows, count } = await client
    .from("unknown_items")
    .select("item_id,section,first_seen_at,seen_count", { count: "exact" })
    .is("notified_at", null)
    .order("first_seen_at")
    .order("item_id")
    .limit(MAX_LISTED)
    .throwOnError();
  if (!rows.length) return 0;

  const { data: chat } = await client
    .rpc("owner_telegram_chat", { p_email: ownerEmail })
    .throwOnError();
  if (!chat) {
    console.warn("[worker] unknown-item digest skipped: owner has no linked Telegram chat");
    return 0;
  }
  try {
    await api.sendMessage(chat, renderUnknownDigest(rows, count ?? rows.length));
  } catch (error) {
    console.warn(
      "[worker] unknown-item digest deferred",
      error instanceof GrammyError ? error.description : "",
    );
    return 0;
  }
  // Rows beyond MAX_LISTED stay unreported and are listed in the next day's digest.
  const bySection = new Map<string, number[]>();
  for (const r of rows) bySection.set(r.section, [...(bySection.get(r.section) ?? []), r.item_id]);
  for (const [section, ids] of bySection)
    await client
      .from("unknown_items")
      .update({ notified_at: now.toISOString() })
      .eq("section", section)
      .in("item_id", ids)
      .throwOnError();
  return rows.length;
}
