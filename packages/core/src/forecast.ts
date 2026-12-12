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
  const accounts = new Map<
    LootResource,
    {
      remaining: number;
      at: number;
      spent: number;
      limits: { at: number; spent: number }[];
    }
  >();
  for (const { item, startAt } of events) {
    const resource = item.resource as LootResource;
    const balance = loot.balances[resource];
    if (!balance || balance.amount === null) continue;
    const capacity = balance.capacity ?? Infinity;
    let account = accounts.get(resource);
    if (!account) {
      account = {
        remaining: Math.min(balance.amount, capacity),
        at: loot.updatedAt,
        spent: 0,
        limits: [],
      };
      accounts.set(resource, account);
    }
    const elapsed = Math.max(0, startAt - account.at);
    const available = Math.min(capacity, account.remaining + (balance.rate * elapsed) / DAY_SEC);
    const projected = Math.max(0, Math.floor(available));
    const shortfall = Math.max(0, item.cost - projected);
    const exceedsCapacity = item.cost > capacity;
    let neededRate: number | null = null;
    if (shortfall && startAt > Math.max(now, loot.updatedAt) && !exceedsCapacity) {
      // At every previous purchase, even perfect farming could have filled only one storage.
      const total = account.spent + item.cost;
      const initial = Math.min(balance.amount, capacity);
      neededRate = Math.ceil(((total - initial) * DAY_SEC) / (startAt - loot.updatedAt));
      for (const limit of account.limits) {
        const deficit = total - limit.spent - capacity;
        if (deficit <= 0) continue;
        if (limit.at >= startAt) {
          neededRate = null;
          break;
        }
        neededRate = Math.max(neededRate, Math.ceil((deficit * DAY_SEC) / (startAt - limit.at)));
      }
    }
    result.set(item.id, {
      projected,
      shortfall,
      exceedsCapacity,
      neededRate,
      status: shortfall === 0 ? "green" : projected >= 0.8 * item.cost ? "amber" : "red",
    });
    if (balance.capacity !== null) account.limits.push({ at: startAt, spent: account.spent });
    account.remaining = available - item.cost;
    account.at = Math.max(account.at, startAt);
    account.spent += item.cost;
  }
  return result;
}
