import {
  forecast,
  planReminders,
  reminderPayloadSchema,
  type LaneKind,
  type Resource,
  type ReminderDraft,
} from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { loadLoot } from "./loot";
import { loadAccountPlan } from "./plan";
import { toIso } from "./importRows";

type Client = SupabaseClient<Database>;
export type ReminderScope = { laneId: string } | { accountId: string } | { userId: string };

export function reminderRows(drafts: readonly ReminderDraft[]) {
  return drafts.map((d) => ({
    occurrence: d.occurrence,
    type: d.type,
    queue_item_id: d.queueItemId,
    due_at: toIso(d.dueAt),
    send_at: toIso(d.sendAt),
    existing_only: d.existingOnly,
    payload: reminderPayloadSchema.parse(d.payload),
  }));
}

/** The revision and nested queue are read in one snapshot. Profile/queue mutations
 * bump that revision transactionally, so stale plans fail the compare-and-replace. */
async function refreshLane(client: Client, laneId: string, now: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: lane } = await client
      .from("lanes")
      .select("*, accounts!inner(user_id), queue_items(*)")
      .eq("id", laneId)
      .maybeSingle()
      .throwOnError();
    if (!lane) return;
    const { data: profile } = await client
      .from("profiles")
      .select("sleep_start,sleep_end,timezone,wake_buffer_min,warn_hours,warn_kinds")
      .eq("user_id", lane.accounts.user_id)
      .single()
      .throwOnError();
    const loot = await loadLoot(client, lane.account_id);
    const plan = loot ? await loadAccountPlan(client, lane.account_id) : null;
    const estimates = forecast(plan?.lanes ?? [], loot, now);
    const drafts = planReminders(
      {
        kind: lane.kind as LaneKind,
        slot: lane.slot,
        currentItemId: lane.current_item_id,
        currentFromLevel: lane.current_from_level,
        finishAt: lane.finish_at ? Date.parse(lane.finish_at) / 1000 : null,
        mutedJob: lane.reminders_muted_job,
        queue: lane.queue_items
          .filter((q) => q.status === "queued")
          .sort((a, b) => a.position - b.position)
          .map((q) => ({
            id: q.id,
            itemId: q.item_id,
            targetLevel: q.target_level,
            resource: q.resource as Resource,
            cost: q.cost,
            durationSec: q.duration_sec,
          })),
      },
      {
        sleep: { start: profile.sleep_start, end: profile.sleep_end, timeZone: profile.timezone },
        wakeBufferMin: profile.wake_buffer_min,
        warnHours: profile.warn_hours,
        warnKinds: profile.warn_kinds as LaneKind[],
      },
      now,
      loot ? { updatedAt: loot.updatedAt, estimates } : undefined,
    );
    const { data: applied } = await client
      .rpc("replace_lane_reminders", {
        p_lane: lane.id,
        p_revision: lane.reminder_revision,
        p_rows: reminderRows(drafts),
      })
      .throwOnError();
    if (applied) return;
  }
  throw new Error("Lane changed during reminder refresh");
}

export async function regenerateReminders(
  client: Client,
  scope: ReminderScope,
  now = Math.floor(Date.now() / 1000),
): Promise<void> {
  if ("laneId" in scope) return refreshLane(client, scope.laneId, now);
  // Keyset pagination also handles users whose accounts span PostgREST's row limit.
  let cursor = "";
  for (;;) {
    let query = client.from("lanes").select("id,accounts!inner(user_id)").order("id").limit(100);
    query =
      "accountId" in scope
        ? query.eq("account_id", scope.accountId)
        : query.eq("accounts.user_id", scope.userId);
    if (cursor) query = query.gt("id", cursor);
    const { data: lanes } = await query.throwOnError();
    for (const lane of lanes) await refreshLane(client, lane.id, now);
    if (lanes.length < 100) return;
    cursor = lanes[lanes.length - 1]!.id;
  }
}

/** Call only after the mutation commits. The dirty flag allows retry without replay. */
export async function refreshAfterSave(client: Client, scope: ReminderScope) {
  try {
    if ("laneId" in scope) {
      const { data } = await client
        .from("lanes")
        .select("account_id")
        .eq("id", scope.laneId)
        .maybeSingle()
        .throwOnError();
      if (data) await regenerateReminders(client, { accountId: data.account_id });
    } else await regenerateReminders(client, scope);
  } catch (error) {
    console.error("[reminders] refresh failed", error);
    return "Saved. Some reminders still need updating. Save your settings to retry.";
  }
}
