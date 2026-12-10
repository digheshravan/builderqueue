import data from "../data/equipment.json";
import { GATE_BUILDING_IDS, staticData } from "./staticData";
import type { ParsedExport } from "./types";

export { MAX_EQUIPMENT_PRIORITIES } from "./equipment-limit";

export const ores = ["shiny", "glowy", "starry"] as const;
export type Ore = (typeof ores)[number];
export type OreCost = Record<Ore, number>;
export type OreBalances = Record<Ore, number | null>;
export type EquipmentPriority = { id: number; target: number };

export const equipmentSource = { url: data.source, gameBuild: data.gameBuild };
const catalog = new Map(
  data.items.flatMap((item) => (item.id === null ? [] : [[item.id, item] as const])),
);

// Capacity by installed Blacksmith level, corroborated by the Blacksmith level table on COC Wiki.
const capacityByLevel = [
  0, 10_000, 15_000, 20_000, 25_000, 30_000, 35_000, 40_000, 45_000, 50_000, 50_000,
];

export function oreCapacity(blacksmith: number): OreCost | null {
  const shiny = capacityByLevel[blacksmith];
  return shiny ? { shiny, glowy: shiny / 10, starry: shiny / 50 } : null;
}

export function equipmentPlan(
  parsed: ParsedExport | null,
  priorities: readonly EquipmentPriority[] = [],
) {
  const instances = parsed?.instances ?? [];
  const blacksmith =
    instances.find((instance) => instance.itemId === GATE_BUILDING_IDS.blacksmith)?.level ?? 0;
  const townHall = parsed?.thLevel ?? 0;
  const owned = new Map(
    instances
      .filter((instance) => instance.section === "equipment" && instance.level !== null)
      .map((instance) => [instance.itemId, instance.level!] as const),
  );
  const options = [...owned]
    .flatMap(([id, current]) => {
      const item = catalog.get(id);
      if (!item) return [];
      const costs = data.tables[item.table] ?? [];
      const targets: { level: number; cost: OreCost }[] = [];
      let cost: OreCost = { shiny: 0, glowy: 0, starry: 0 };
      for (let next = current + 1; next <= costs.length; next++) {
        const [gate, shiny, glowy, starry] = costs[next - 1] ?? [];
        const requiredTownHall = gate
          ? staticData.level(GATE_BUILDING_IDS.blacksmith, gate)?.thRequired
          : null;
        if (
          !gate ||
          gate > blacksmith ||
          !requiredTownHall ||
          requiredTownHall > townHall ||
          shiny === undefined ||
          glowy === undefined ||
          starry === undefined
        )
          break;
        cost = {
          shiny: cost.shiny + shiny,
          glowy: cost.glowy + glowy,
          starry: cost.starry + starry,
        };
        targets.push({ level: next, cost });
      }
      return targets.length
        ? [{ id, name: item.name, hero: item.hero, rarity: item.rarity, current, targets }]
        : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const optionById = new Map(options.map((option) => [option.id, option]));
  const queue = priorities.flatMap((priority) => {
    const current = owned.get(priority.id);
    if (current !== undefined && current >= priority.target) return [];
    const option = optionById.get(priority.id);
    const goal = option?.targets.find(({ level }) => level === priority.target);
    return [
      {
        ...priority,
        current: current ?? null,
        name: catalog.get(priority.id)?.name ?? staticData.nameOf(priority.id).name,
        goal: goal?.cost ?? null,
        nextCost: option?.targets[0]?.cost ?? null,
      },
    ];
  });
  const unsupported = [...owned.keys()].filter((id) => !catalog.has(id));
  return { options, queue, capacity: oreCapacity(blacksmith), unsupported, blacksmith };
}

export type EquipmentPlan = ReturnType<typeof equipmentPlan>;

/** Ore cost to reach each level, with the Blacksmith level that gates it; null if not in the catalog. */
export function equipmentLevels(id: number) {
  const item = catalog.get(id);
  if (!item) return null;
  const levels = (data.tables[item.table] ?? []).flatMap((row, i) => {
    const [gate, shiny, glowy, starry] = row;
    if (gate === undefined || shiny === undefined || glowy === undefined || starry === undefined)
      return [];
    return [{ level: i + 1, blacksmith: gate, cost: { shiny, glowy, starry } as OreCost }];
  });
  return { name: item.name, hero: item.hero, rarity: item.rarity, levels };
}
