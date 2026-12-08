import type { EquipmentPriority, OreBalances } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type Client = SupabaseClient<Database>;

export type SavedBlacksmithPlan = {
  revision: number;
  priorities: EquipmentPriority[];
  balances: OreBalances;
};

function isPriority(value: unknown): value is EquipmentPriority {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    "target" in value &&
    typeof value.id === "number" &&
    typeof value.target === "number" &&
    Number.isSafeInteger(value.id) &&
    Number.isSafeInteger(value.target)
  );
}

export async function loadBlacksmithPlan(
  client: Client,
  accountId: string,
): Promise<SavedBlacksmithPlan> {
  const { data } = await client
    .from("blacksmith_plans")
    .select("*")
    .eq("account_id", accountId)
    .maybeSingle()
    .throwOnError();
  return {
    revision: data?.revision ?? 0,
    priorities: Array.isArray(data?.priorities) ? data.priorities.filter(isPriority) : [],
    balances: {
      shiny: data?.shiny ?? null,
      glowy: data?.glowy ?? null,
      starry: data?.starry ?? null,
    },
  };
}

export async function saveBlacksmithPlan(
  client: Client,
  accountId: string,
  exportedAt: string,
  plan: SavedBlacksmithPlan,
) {
  const { data } = await client
    .rpc("save_blacksmith_plan", {
      p_account_id: accountId,
      p_expected_export: exportedAt,
      p_expected_revision: plan.revision,
      p_priorities: plan.priorities,
      p_balances: plan.balances,
    })
    .throwOnError();
  return data;
}
