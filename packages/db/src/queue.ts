import { allQueueOptions, parseExport, staticData, type QueueLaneKind } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

import { refreshAfterSave, type ReminderScope } from "./reminders";

export type MutationResult = { ok: true; warning?: string } | { ok: false; message: string };

async function saved(
  client: SupabaseClient<Database>,
  scope: ReminderScope,
): Promise<MutationResult> {
  const warning = await refreshAfterSave(client, scope);
  return warning ? { ok: true, warning } : { ok: true };
}

const RPC_MESSAGES: Record<string, string> = {
  lane_not_found: "That lane no longer exists.",
  queue_full: "That lane already has 3 queued upgrades.",
  already_queued: "That upgrade is already queued.",
  queue_changed: "The queue changed. Reload and try again.",
  account_not_found: "That account no longer exists.",
};

const failed = (message: string): Extract<MutationResult, { ok: false }> => ({
  ok: false,
  message: RPC_MESSAGES[message] ?? "Couldn't save. Please try again.",
});

/**
 * Queues an upgrade. Only the lane, item and level come from the caller: copies, cost, resource
 * and duration are re-derived from the account's stored export and static data.
 */
export async function addQueueItemWithId(
  client: SupabaseClient<Database>,
  input: { laneId: string; itemId: number; targetLevel: number },
): Promise<{ ok: true; id: string; warning?: string } | { ok: false; message: string }> {
  const { data: lane } = await client
    .from("lanes")
    .select("kind, accounts(raw_export)")
    .eq("id", input.laneId)
    .maybeSingle();
  // Helpers and the event (goblin) builder are never planned.
  if (!lane || lane.kind === "helper" || lane.kind === "goblin") return failed("lane_not_found");
  const parsed = parseExport(lane.accounts?.raw_export);
  if (!parsed.ok) return { ok: false, message: "Re-import this account's export first." };

  const option = allQueueOptions(parsed.value, staticData, lane.kind as QueueLaneKind, []).find(
    (o) => o.itemId === input.itemId && o.targetLevel === input.targetLevel,
  );
  if (!option) return { ok: false, message: "That upgrade isn't available on this lane." };

  const { data: id, error } = await client.rpc("add_queue_item", {
    p_lane_id: input.laneId,
    p_item_id: option.itemId,
    p_target_level: option.targetLevel,
    p_resource: option.resource,
    p_cost: option.cost,
    p_duration_sec: option.durationSec,
    p_max_copies: option.copies,
  });
  if (error) return failed(error.message);
  const warning = await refreshAfterSave(client, { laneId: input.laneId });
  return warning ? { ok: true, id, warning } : { ok: true, id };
}

export async function addQueueItem(
  client: SupabaseClient<Database>,
  input: Parameters<typeof addQueueItemWithId>[1],
): Promise<MutationResult> {
  const result = await addQueueItemWithId(client, input);
  if (!result.ok) return result;
  return result.warning ? { ok: true, warning: result.warning } : { ok: true };
}

export async function reorderQueue(
  client: SupabaseClient<Database>,
  input: { laneId: string; ids: string[] },
): Promise<MutationResult> {
  const { error } = await client.rpc("reorder_queue", {
    p_lane_id: input.laneId,
    p_ids: input.ids,
  });
  return error ? failed(error.message) : saved(client, { laneId: input.laneId });
}

export async function removeQueueItem(
  client: SupabaseClient<Database>,
  id: string,
): Promise<MutationResult> {
  const { data, error } = await client.from("queue_items").delete().eq("id", id).select("lane_id");
  return error || !data[0] ? failed("queue_changed") : saved(client, { laneId: data[0].lane_id });
}

export async function overrideQueueItem(
  client: SupabaseClient<Database>,
  input: { id: string; cost: number; durationSec: number },
): Promise<MutationResult> {
  const { data, error } = await client
    .from("queue_items")
    .update({ cost: input.cost, duration_sec: input.durationSec })
    .eq("id", input.id)
    .select("lane_id");
  return error || !data[0] ? failed("queue_changed") : saved(client, { laneId: data[0].lane_id });
}

export async function setBuilderCount(
  client: SupabaseClient<Database>,
  input: { accountId: string; count: number },
): Promise<MutationResult> {
  const { error } = await client.rpc("set_builder_count", {
    p_account_id: input.accountId,
    p_count: input.count,
  });
  return error ? failed(error.message) : saved(client, { accountId: input.accountId });
}
