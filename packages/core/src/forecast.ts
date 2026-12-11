import { DAY_SEC, scheduleLane, type PlanLane } from "./schedule";

export const lootResources = ["gold", "elixir", "dark_elixir"] as const;
export type LootResource = (typeof lootResources)[number];
export type LootSnapshot = {
  updatedAt: number;
  balances: Record<LootResource, { amount: number | null; rate: number; capacity: number | null }>;
};

export interface LootEstimate {
  projected: number;
  shortfall: number;
  neededRate: number | null;
  status: "green" | "amber" | "red";
  exceedsCapacity: boolean;
}

export function parseLootAmount(input: string): number | null {
  const match = /^(\d+(?:\.\d+)?)([kmb]?)$/i.exec(input.trim());
  if (!match) return null;
  const scale = { "": 1, k: 1000, m: 1000000, b: 1000000000 };
  const amount = Number(match[1]) * scale[match[2]!.toLowerCase() as keyof typeof scale];
  return Number.isSafeInteger(amount) && amount <= 1e12 ? amount : null;
}

export function forecast(lanes: readonly PlanLane[], loot: LootSnapshot | null, now: number) {
  const result = new Map<string, LootEstimate>();
  if (!loot) return result;
  const events = [...lanes]
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.slot - b.slot)
    .flatMap((lane) => scheduleLane(lane, now).segments)
    .sort((a, b) => a.startAt - b.startAt);
  const spent = new Map<LootResource, number>();
  for (const { item, startAt } of events) {
    const resource = item.resource as LootResource;
    const balance = loot.balances[resource];
    if (!balance || balance.amount === null) continue;
    const days = Math.max(0, startAt - loot.updatedAt) / DAY_SEC;
    const earlier = spent.get(resource) ?? 0;
    const projected = Math.max(
      0,
      Math.floor(
        Math.min(balance.capacity ?? Infinity, balance.amount + balance.rate * days - earlier),
      ),
    );
    const shortfall = Math.max(0, item.cost - projected);
    const exceedsCapacity = balance.capacity !== null && item.cost > balance.capacity;
    result.set(item.id, {
      projected,
      shortfall,
      exceedsCapacity,
      neededRate:
        shortfall && days && startAt > now && !exceedsCapacity
          ? Math.ceil((item.cost + earlier - balance.amount) / days)
          : null,
      status: shortfall === 0 ? "green" : projected >= 0.8 * item.cost ? "amber" : "red",
    });
    spent.set(resource, earlier + item.cost);
  }
  return result;
}
