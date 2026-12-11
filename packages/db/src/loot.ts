import { lootResources, type LootSnapshot } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

type Client = SupabaseClient<Database>;
type LootRow = Database["public"]["Tables"]["loot"]["Insert"];

export async function loadLoot(client: Client, accountId: string): Promise<LootSnapshot | null> {
  const { data } = await client
    .from("loot")
    .select("*")
    .eq("account_id", accountId)
    .maybeSingle()
    .throwOnError();
  if (!data) return null;
  const [gold, elixir, dark_elixir] = lootResources.map((_, i) => {
    const key = (["gold", "elixir", "dark"] as const)[i]!;
    return { amount: data[key], rate: data[`${key}_rate`], capacity: data[`storage_${key}`] };
  });
  return {
    updatedAt: Date.parse(data.updated_at) / 1000,
    balances: { gold: gold!, elixir: elixir!, dark_elixir: dark_elixir! },
  };
}

export async function saveLoot(client: Client, row: LootRow) {
  const { account_id, ...values } = row;
  for (const value of Object.values(values)) {
    if (
      value !== null &&
      (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > 1e12)
    )
      throw new Error("Invalid loot value");
  }
  await client
    .from("loot")
    .upsert({ account_id, ...values, updated_at: new Date().toISOString() })
    .throwOnError();
}
