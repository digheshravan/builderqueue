import { regenerateReminders, type Database, type Json } from "@builderqueue/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatLocal } from "@builderqueue/core";
import { GrammyError, type Api } from "grammy";
import { renderReminder, itemName, type Reminder } from "./messages";

export type Client = SupabaseClient<Database>;
export type Transport = Pick<Api, "sendMessage" | "editMessageText">;

export function confirmation(result: Json) {
  const r = result as {
    action: string;
    until: string;
    item: number;
    level: number;
    timezone: string;
  };
  if (r.action === "skip") return "⏭ Moved to the bottom of the queue.";
  const when = formatLocal(Date.parse(r.until) / 1000, r.timezone);
  return r.action === "snooze"
    ? `⏰ Snoozed until ${when}.`
    : `✅ Started ${itemName(r.item)} L${r.level}, finishes ${when}.`;
}

export async function editReceipt(
  client: Client,
  api: Transport,
  chat: number,
  message: number,
  result: Json,
) {
  try {
    await api.editMessageText(chat, message, confirmation(result), {
      reply_markup: { inline_keyboard: [] },
    });
  } catch (error) {
    // Telegram may have accepted the previous edit before we recorded it. Deleted
    // or permanently inaccessible messages also need no further edit attempts.
    if (!(
      error instanceof GrammyError &&
      (error.error_code === 403 ||
        (error.error_code === 400 &&
          /message is not modified|message to edit not found|message can't be edited/i.test(
            error.description,
          )))
    ))
      throw error;
  }
  await client
    .from("telegram_callbacks")
    .update({ edited: true })
    .eq("chat_id", chat)
    .eq("message_id", message)
    .throwOnError();
}

export async function deliver(client: Client, api: Transport, site: string, row: Reminder) {
  const token = row.claim_token!;
  const { data: context } = await client
    .rpc("telegram_delivery_context", { p_id: row.id, p_token: token })
    .maybeSingle()
    .throwOnError();
  const finish = (values: Database["public"]["Tables"]["reminders"]["Update"]) =>
    client
      .from("reminders")
      .update({ ...values, claim_token: null, lease_until: null })
      .eq("id", row.id)
      .eq("claim_token", token)
      .throwOnError();
  if (!context) {
    await finish({});
    return;
  }
  let rendered: ReturnType<typeof renderReminder>;
  try {
    rendered = renderReminder(
      row,
      context.timezone,
      // Always name the village: people with several accounts need to know which one.
      `[${context.nickname}] `,
      site,
    );
  } catch {
    // A payload that can't be read will never become readable: cancel it instead of retrying,
    // so bad rows can't hold up everyone else's reminders.
    await finish({ status: "cancelled" });
    console.warn("[worker] unreadable reminder cancelled", row.id);
    return;
  }
  let messageId: number;
  try {
    const { text, keyboard } = rendered;
    const message = await api.sendMessage(context.chat_id, text, { reply_markup: keyboard });
    messageId = message.message_id;
  } catch (error) {
    const wait = Math.max(
      Math.min(3600, 30 * 2 ** Math.min(7, row.attempts - 1)),
      error instanceof GrammyError ? (error.parameters.retry_after ?? 0) : 0,
    );
    await finish({ retry_at: new Date(Date.now() + wait * 1000).toISOString() });
    console.warn(
      "[worker] delivery deferred",
      row.id,
      error instanceof GrammyError ? error.description : "",
    );
    return;
  }
  await finish({
    status: "sent",
    sent_at: new Date().toISOString(),
    telegram_message_id: messageId,
    retry_at: null,
    attempts: 0,
  });
}

export async function repairDirtyLanes(client: Client, stopping = () => false) {
  let cursor = "";
  for (;;) {
    let query = client
      .from("lanes")
      .select("id")
      .eq("reminders_dirty", true)
      .order("id")
      .limit(100);
    if (cursor) query = query.gt("id", cursor);
    const { data: lanes } = await query.throwOnError();
    for (const lane of lanes) {
      if (stopping()) return;
      try {
        await regenerateReminders(client, { laneId: lane.id });
      } catch {
        console.warn("[worker] lane refresh deferred", lane.id);
      }
    }
    if (lanes.length < 100) break;
    cursor = lanes[lanes.length - 1]!.id;
  }
}

export async function tick(client: Client, api: Transport, site: string, stopping = () => false) {
  await repairDirtyLanes(client, stopping);
  for (let i = 0; i < 100 && !stopping(); i++) {
    const { data: row } = await client.rpc("claim_telegram_reminder").maybeSingle().throwOnError();
    if (!row) break;
    await deliver(client, api, site, row);
  }
  let cursor = "";
  for (;;) {
    let query = client
      .from("telegram_callbacks")
      .select("callback_id,chat_id,message_id,result")
      .eq("edited", false)
      .order("callback_id")
      .limit(100);
    if (cursor) query = query.gt("callback_id", cursor);
    const { data: receipts } = await query.throwOnError();
    for (const r of receipts) {
      if (stopping()) return;
      try {
        await editReceipt(client, api, r.chat_id, r.message_id, r.result);
      } catch {
        console.warn("[worker] message edit deferred", r.message_id);
      }
    }
    if (receipts.length < 100) return;
    cursor = receipts[receipts.length - 1]!.callback_id;
  }
}
