import type { StaticData } from "./staticData";
import type { ParsedExport } from "./types";

/** True if the helper shortens timers (Builder's Apprentice, Lab Assistant); false for e.g. the Alchemist. */
export function helperSpeedsUpTimers(data: StaticData, itemId: number): boolean {
  return (data.lookup(itemId)?.levels ?? []).some((l) => (l.boost ?? 0) > 0);
}

export interface HelperStep {
  level: number;
  gems: number;
  thRequired: number | null;
}

export interface HelperProgress {
  itemId: number;
  name: string;
  /** 0 when the helper isn't in the export (not unlocked). */
  level: number;
  maxLevel: number;
  isMax: boolean;
  /** Levels still to buy, each with its gem cost and Town Hall requirement. */
  steps: HelperStep[];
  gemsToMax: number;
  speedsUpTimers: boolean;
}

/** Level, max level and remaining gem costs for every helper in the static data, in ID order. */
export function helperProgress(parsed: ParsedExport, data: StaticData): HelperProgress[] {
  const ids = [93000000, 93000001, 93000002].filter((id) => data.lookup(id)?.levels.length);
  return ids.map((itemId) => {
    const item = data.lookup(itemId)!;
    const level = parsed.helpers.find((h) => h.itemId === itemId)?.level ?? 0;
    const maxLevel = Math.max(...item.levels.map((l) => l.level));
    const steps = item.levels
      .filter((l) => l.level > level)
      .sort((a, b) => a.level - b.level)
      .map((l) => ({ level: l.level, gems: l.cost, thRequired: l.thRequired }));
    return {
      itemId,
      name: item.name,
      level,
      maxLevel,
      isMax: level >= maxLevel,
      steps,
      gemsToMax: steps.reduce((sum, s) => sum + s.gems, 0),
      speedsUpTimers: helperSpeedsUpTimers(data, itemId),
    };
  });
}
