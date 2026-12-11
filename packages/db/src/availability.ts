import { helperSpeedsUpTimers, staticData, visibleLanes, type LaneKind } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

const laneOrder: LaneKind[] = ["builder", "goblin", "lab", "pet", "bb_builder", "bb_lab", "helper"];

const seconds = (value: string | null) => (value === null ? null : Date.parse(value) / 1000);

export async function loadVillageAvailability(
  client: SupabaseClient<Database>,
  userId: string,
  now: number,
) {
  const { data: accounts } = await client
    .from("accounts")
    .select(
      "id,tag,nickname,th_level,last_export_at,coc_verified_at,builder_count,lanes(id,kind,slot,current_item_id,finish_at,queue_items(status))",
    )
    .eq("user_id", userId)
    .throwOnError();

  return accounts.map((account) => {
    // Level-only helpers (the Alchemist) have no timer to show; see the Helpers page for levels.
    const timedLanes = account.lanes.filter(
      (lane) =>
        lane.kind !== "helper" ||
        lane.current_item_id === null ||
        helperSpeedsUpTimers(staticData, lane.current_item_id),
    );
    const lanes = timedLanes.map((lane) => ({
      id: lane.id,
      kind: lane.kind as LaneKind,
      slot: lane.slot,
      finishAt: seconds(lane.finish_at),
      helperName:
        lane.kind === "helper" && lane.current_item_id !== null
          ? staticData.nameOf(lane.current_item_id).name
          : null,
      queue: lane.queue_items.filter((item) => item.status === "queued"),
    }));
    return {
      id: account.id,
      tag: account.tag,
      nickname: account.nickname,
      townHall: account.th_level,
      exportedAt: seconds(account.last_export_at),
      verified: account.coc_verified_at !== null,
      lanes: visibleLanes(lanes, account.builder_count, now)
        .sort((a, b) => laneOrder.indexOf(a.kind) - laneOrder.indexOf(b.kind) || a.slot - b.slot)
        .map(({ queue, ...lane }) => ({ ...lane, queued: queue.length })),
    };
  });
}

export async function loadAccountAvailability(
  client: SupabaseClient<Database>,
  userId: string,
  now: number,
) {
  const accounts = await loadVillageAvailability(client, userId, now);
  return accounts
    .flatMap(({ id: accountId, nickname, lanes }) =>
      lanes
        .filter((lane) => lane.kind !== "helper")
        .map(({ id, kind, slot, finishAt }) => ({
          id,
          kind,
          slot,
          accountId,
          nickname,
          freeAt: Math.max(finishAt ?? now, now),
        })),
    )
    .sort(
      (a, b) =>
        a.freeAt - b.freeAt ||
        a.nickname.localeCompare(b.nickname) ||
        a.kind.localeCompare(b.kind) ||
        a.slot - b.slot ||
        a.id.localeCompare(b.id),
    );
}
