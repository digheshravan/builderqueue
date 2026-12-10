import type { StaticData } from "./staticData";
import type { ParsedExport, Village } from "./types";

export const HOME_WALL_ID = 1000010;
export const BUILDER_WALL_ID = 1000033;

export interface WallLevelGroup {
  level: number;
  count: number;
  /** Cost to take one wall from this level to the max level. */
  costToMax: number;
}

export interface WallSummary {
  total: number;
  maxLevel: number;
  maxed: number;
  /** Highest level first. */
  groups: WallLevelGroup[];
  /** Cost of one wall step to reach `level`, keyed by level. */
  stepCost: Record<number, number>;
  totalToMax: number;
}

export type WallCounts = Record<number, number>;

export interface WallStep {
  count: number;
  from: number;
  to: number;
  gold: number;
  elixir: number;
}

export type WallPlanMode = "max-first" | "cheapest-first";

export interface WallPlan {
  steps: WallStep[];
  spent: { gold: number; elixir: number };
  left: { gold: number; elixir: number };
  after: WallCounts;
}

/** A village's walls by level, with costs to the max level its hall (Town Hall or Builder
 * Hall) allows. */
export function wallSummary(
  parsed: ParsedExport,
  data: Pick<StaticData, "lookup">,
  village: Village = "home",
): WallSummary | null {
  const section = village === "builder" ? "buildings2" : "buildings";
  const wallId = village === "builder" ? BUILDER_WALL_ID : HOME_WALL_ID;
  const hall = village === "builder" ? parsed.bhLevel : parsed.thLevel;
  const counts: WallCounts = {};
  for (const i of parsed.instances) {
    if (i.section !== section || i.itemId !== wallId || i.level === null) continue;
    counts[i.level] = (counts[i.level] ?? 0) + 1;
  }
  const levels = Object.keys(counts).map(Number);
  if (levels.length === 0) return null;

  const stepCost: Record<number, number> = {};
  let maxLevel = Math.max(...levels);
  for (const l of data.lookup(wallId)?.levels ?? []) {
    stepCost[l.level] = l.cost;
    const allowed = hall === null || l.thRequired === null || l.thRequired <= hall;
    if (allowed) maxLevel = Math.max(maxLevel, l.level);
  }
  return summarizeWalls(counts, maxLevel, stepCost);
}

export function summarizeWalls(
  counts: WallCounts,
  maxLevel: number,
  stepCost: Record<number, number>,
): WallSummary {
  const groups = Object.entries(counts)
    .map(([level, count]) => ({ level: Number(level), count }))
    .filter(({ count }) => count > 0)
    .sort((a, b) => b.level - a.level)
    .map(({ level, count }) => ({
      level,
      count,
      costToMax: costBetween(level, maxLevel, stepCost),
    }));
  return {
    total: groups.reduce((s, g) => s + g.count, 0),
    maxLevel,
    maxed: counts[maxLevel] ?? 0,
    groups,
    stepCost,
    totalToMax: groups.reduce((s, g) => s + g.count * g.costToMax, 0),
  };
}

function costBetween(from: number, to: number, stepCost: Record<number, number>): number {
  let sum = 0;
  for (let l = from + 1; l <= to; l++) sum += stepCost[l] ?? 0;
  return sum;
}

/**
 * Spends spare loot on walls, one level per step. Walls take gold or elixir
 * (OPEN_QUESTIONS #36): gold pays first, then elixir, and each wall step is paid with one
 * resource. "max-first" finishes the highest walls first; "cheapest-first" raises the
 * lowest walls first. Stops at the first step it can't fully pay for.
 */
export function planWalls(
  counts: WallCounts,
  maxLevel: number,
  stepCost: Record<number, number>,
  budget: { gold: number; elixir: number },
  mode: WallPlanMode,
): WallPlan {
  const after: WallCounts = { ...counts };
  let gold = Math.max(0, budget.gold);
  let elixir = Math.max(0, budget.elixir);
  const steps: WallStep[] = [];

  for (;;) {
    const open = Object.keys(after)
      .map(Number)
      .filter((l) => l < maxLevel && (after[l] ?? 0) > 0);
    if (open.length === 0) break;
    const from = mode === "max-first" ? Math.max(...open) : Math.min(...open);
    const cost = stepCost[from + 1];
    if (!cost) break;
    const count = after[from]!;
    const byGold = Math.min(count, Math.floor(gold / cost));
    const byElixir = Math.min(count - byGold, Math.floor(elixir / cost));
    const moved = byGold + byElixir;
    if (moved === 0) break;
    gold -= byGold * cost;
    elixir -= byElixir * cost;
    after[from] = count - moved;
    after[from + 1] = (after[from + 1] ?? 0) + moved;
    steps.push({ count: moved, from, to: from + 1, gold: byGold * cost, elixir: byElixir * cost });
    if (moved < count) break;
  }

  return {
    steps,
    spent: { gold: Math.max(0, budget.gold) - gold, elixir: Math.max(0, budget.elixir) - elixir },
    left: { gold, elixir },
    after,
  };
}
