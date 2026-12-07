import { visibleLanes, type LaneKind } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export async function loadAccountAvailability(
  client: SupabaseClient<Database>,
  userId: string,
  now: number,
) {
  const { data: accounts } = await client
    .from("accounts")
    .select("id,nickname,builder_count,lanes(id,kind,slot,finish_at,queue_items(status))")
    .eq("user_id", userId)
    .order("id")
    .throwOnError();

  return accounts
    .flatMap((account) => {
      const lanes = account.lanes
        .filter((lane) => lane.kind !== "helper")
        .map((lane) => ({
          id: lane.id,
          kind: lane.kind as LaneKind,
          slot: lane.slot,
          finishAt: lane.finish_at === null ? null : Date.parse(lane.finish_at) / 1000,
          queue: lane.queue_items.filter((item) => item.status === "queued"),
        }));
      return visibleLanes(lanes, account.builder_count, now).map(
        ({ id, kind, slot, finishAt }) => ({
          id,
          kind,
          slot,
          accountId: account.id,
          nickname: account.nickname,
          freeAt: Math.max(finishAt ?? now, now),
        }),
      );
    })
    .sort(
      (a, b) =>
        a.freeAt - b.freeAt ||
        a.nickname.localeCompare(b.nickname) ||
        a.kind.localeCompare(b.kind) ||
        a.slot - b.slot ||
        a.id.localeCompare(b.id),
    );
}
