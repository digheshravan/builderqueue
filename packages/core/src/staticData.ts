import rawData from "../data/static.json";
import type { StaticDataFile, StaticItem, StaticLevel } from "./static/types";
import type { ItemInstance, ParsedExport } from "./types";

export interface NameResult {
  name: string;
  known: boolean;
}

export interface UpgradeOption {
  instance: ItemInstance;
  item: StaticItem;
  next: StaticLevel;
}

export interface StaticData {
  version: string;
  source: StaticDataFile["source"];
  fetchedAt: string;
  lookup(id: number): StaticItem | undefined;
  /** Never invents a name: unknown IDs come back as `Unknown (ID n)` with known=false. */
  nameOf(id: number): NameResult;
  level(id: number, level: number): StaticLevel | undefined;
  nextLevel(id: number, currentLevel: number): StaticLevel | undefined;
  upgradeable(parsed: ParsedExport): UpgradeOption[];
}

export function unknownName(id: number): string {
  return `Unknown (ID ${id})`;
}

/** Home Village buildings whose level gates research, pets and heroes. */
export const GATE_BUILDING_IDS: Record<NonNullable<StaticLevel["requires"]>["building"], number> = {
  laboratory: 1000007,
  pet_house: 1000068,
  blacksmith: 1000070,
  hero_hall: 1000071,
};

/** Current level of a gate building (its from-level while upgrading); 0 if not in the export. */
function gateLevel(parsed: ParsedExport, id: number): number {
  return parsed.instances.reduce(
    (max, i) => (i.itemId === id ? Math.max(max, i.level ?? 0) : max),
    0,
  );
}

/** Builder Base building whose level gates Builder Base troop research. */
export const STAR_LABORATORY_ID = 1000046;

/**
 * Builder Base troops share one level scale in game (1–20), and so do Builder Base heroes
 * (1–35): one unlocked at a later Builder Hall starts high (Hog Glider at 15). The game data
 * numbers each item's levels from 1, so shift them to end at the top of their scale, the
 * longest item's level count. Exports and Clash Ninja use the game's numbers.
 */
function onBuilderScale(items: StaticDataFile["items"]): StaticDataFile["items"] {
  const scaled = (item: StaticItem) =>
    item.village === "builder" && (item.category === "troops" || item.category === "heroes");
  const top = new Map<string, number>();
  for (const item of Object.values(items)) {
    if (!scaled(item)) continue;
    top.set(item.category, Math.max(top.get(item.category) ?? 0, item.levels.length));
  }
  return Object.fromEntries(
    Object.entries(items).map(([id, item]) => {
      if (!scaled(item) || item.levels.length === 0) return [id, item];
      const shift = top.get(item.category)! - Math.max(...item.levels.map((l) => l.level));
      return shift > 0
        ? [id, { ...item, levels: item.levels.map((l) => ({ ...l, level: l.level + shift })) }]
        : [id, item];
    }),
  );
}

export function createStaticData(file: StaticDataFile): StaticData {
  const items = onBuilderScale(file.items);
  const lookup = (id: number) => items[String(id)];
  const level = (id: number, lvl: number) => lookup(id)?.levels.find((l) => l.level === lvl);

  return {
    version: file.version,
    source: file.source,
    fetchedAt: file.fetchedAt,
    lookup,
    nameOf(id) {
      const item = lookup(id);
      return item ? { name: item.name, known: true } : { name: unknownName(id), known: false };
    },
    level,
    nextLevel: (id, current) => level(id, current + 1),
    upgradeable(parsed) {
      const th = parsed.thLevel ?? 0;
      // Builder Base levels' required_townhall is the Builder Hall level.
      const bh = parsed.bhLevel ?? 0;
      const out: UpgradeOption[] = [];
      for (const instance of parsed.instances) {
        if (instance.running || instance.level === null) continue;
        const item = lookup(instance.itemId);
        if (!item || item.levels.length === 0) continue;
        const next = item.levels.find((l) => l.level === instance.level! + 1);
        if (!next || next.durationSec <= 0) continue;
        const hall = instance.village === "builder" ? bh : th;
        if (next.thRequired !== null && next.thRequired > hall) continue;
        // Home Village gates are Home Village buildings. Builder Base troops' "laboratory"
        // requirement is the Star Laboratory.
        if (next.requires) {
          const gate =
            instance.village === "builder"
              ? next.requires.building === "laboratory"
                ? STAR_LABORATORY_ID
                : null
              : GATE_BUILDING_IDS[next.requires.building];
          if (gate !== null && gateLevel(parsed, gate) < next.requires.level) continue;
        }
        out.push({ instance, item, next });
      }
      return out.sort((a, b) => a.next.durationSec - b.next.durationSec);
    },
  };
}

/** The synced data set shipped with core. */
export const staticData: StaticData = createStaticData(rawData as StaticDataFile);
