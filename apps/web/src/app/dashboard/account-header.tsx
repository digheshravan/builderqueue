import "server-only";
import type { Village } from "@builderqueue/core";
import type { AccountPlan } from "@builderqueue/db";
import { createClient } from "@/lib/supabase/server";
import type { PlannerTab } from "./planner-tabs";
import { VillageHeader } from "./village-header";
import { villageLanes } from "./village-lanes";

/** The village card for the planner tabs: identical to the one on Upgrades. */
export async function AccountHeader({
  plan,
  now,
  timezone,
  current,
  village = "home",
}: {
  plan: AccountPlan;
  village?: Village;
  now: number;
  timezone: string;
  current: PlannerTab;
}) {
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("accounts")
    .select("last_export_at, coc_verified_at, th_level")
    .eq("id", plan.account.id)
    .maybeSingle();
  if (error) throw new Error("Could not load the village.", { cause: error });
  const { hallLevel, nextFreeAt, stats } = villageLanes(plan, village, now, row?.th_level ?? null);
  return (
    <VillageHeader
      id={plan.account.id}
      nickname={plan.account.nickname}
      tag={plan.account.tag}
      verified={Boolean(row?.coc_verified_at)}
      exportedAt={row?.last_export_at ? Date.parse(row.last_export_at) / 1000 : null}
      timezone={timezone}
      village={village}
      level={hallLevel}
      nextFreeAt={nextFreeAt}
      now={now}
      stats={stats}
      current={current}
    />
  );
}
