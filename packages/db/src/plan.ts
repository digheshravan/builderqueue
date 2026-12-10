import {
  parseExport,
  type LaneKind,
  type ParsedExport,
  type PlanLane,
  type PlannedItem,
  type Resource,
} from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export interface QueuedItem extends PlannedItem {
  itemId: number;
  targetLevel: number;
}

export interface StoredPlanLane extends PlanLane<QueuedItem> {
  id: string;
  currentItemId: number | null;
  currentFromLevel: number | null;
  /** Job key whose completion reminders the user turned off. */
  mutedJob?: string | null;
}

export interface AccountPlan {
  account: { id: string; tag: string; nickname: string; builderCount: number };
  /** The stored export, re-parsed; null if it no longer validates. */
  parsed: ParsedExport | null;
  /** Builders, lab, pet house, Builder Base builders and Star Laboratory, in that order.
   * Helpers are not included yet. */
  lanes: StoredPlanLane[];
}

const ORDER: LaneKind[] = ["builder", "lab", "pet", "bb_builder", "bb_lab"];
const seconds = (iso: string | null) => (iso ? Date.parse(iso) / 1000 : null);

/** One account's lanes with their queues. RLS limits this to the signed-in user. */
export async function loadAccountPlan(
  client: SupabaseClient<Database>,
  accountId: string,
): Promise<AccountPlan | null> {
  const [{ data: account, error: accountError }, { data: lanes, error }] = await Promise.all([
    client
      .from("accounts")
      .select("id, tag, nickname, builder_count, raw_export")
      .eq("id", accountId)
      .maybeSingle(),
    client
      .from("lanes")
      .select(
        "id, kind, slot, current_item_id, current_from_level, finish_at, reminders_muted_job, queue_items(*)",
      )
      .eq("account_id", accountId)
      .neq("kind", "helper"),
  ]);
  if (accountError || error) throw accountError ?? error;
  if (!account) return null;
  const parsed = parseExport(account.raw_export);

  return {
    account: {
      id: account.id,
      tag: account.tag,
      nickname: account.nickname,
      builderCount: account.builder_count,
    },
    parsed: parsed.ok ? parsed.value : null,
    lanes: (lanes ?? [])
      .map((l) => ({
        id: l.id,
        kind: l.kind as LaneKind,
        slot: l.slot,
        currentItemId: l.current_item_id,
        currentFromLevel: l.current_from_level,
        finishAt: seconds(l.finish_at),
        mutedJob: l.reminders_muted_job,
        queue: l.queue_items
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
      }))
      .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) || a.slot - b.slot),
  };
}
