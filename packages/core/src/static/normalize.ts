import type { Resource, StaticItem, StaticLevel, Village } from "./types";

/**
 * Normalises ClashKingAssets `assets/static_data.json` into our StaticItem shape.
 *
 * Source conventions differ by category:
 * - buildings / traps: `levels[i]` holds the cost and time to REACH that level (`build_cost`, `build_time`).
 * - troops / spells / heroes / pets / guardians: `levels[i]` holds the cost and time to upgrade
 *   FROM that level to the next (`upgrade_cost`, `upgrade_time`; the max level has 0).
 *   Requirements (`required_townhall`, `required_lab_level`, ...) sit on the level they unlock.
 * We normalise everything to "cost/time to reach level L".
 */

const TO_CATEGORIES = ["buildings", "traps"] as const;
const FROM_CATEGORIES = ["troops", "spells", "heroes", "pets", "guardians"] as const;
const NAME_ONLY_CATEGORIES = ["helpers", "equipment"] as const;

type RawLevel = Record<string, unknown>;
interface RawItem {
  _id?: unknown;
  name?: unknown;
  village?: unknown;
  upgrade_resource?: unknown;
  levels?: unknown;
}

const RESOURCE_MAP: Record<string, Resource> = {
  Gold: "gold",
  Elixir: "elixir",
  "Dark Elixir": "dark_elixir",
  "Builder Gold": "builder_gold",
  "Builder Elixir": "builder_elixir",
  Gems: "gems",
};

function toResource(raw: unknown): Resource {
  return typeof raw === "string" ? (RESOURCE_MAP[raw] ?? "unknown") : "unknown";
}

function toVillage(raw: unknown): Village {
  return raw === "builderBase" ? "builder" : "home";
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function numOrNull(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function requiresOf(l: RawLevel): StaticLevel["requires"] {
  const pairs = [
    ["required_lab_level", "laboratory"],
    ["required_pet_house_level", "pet_house"],
    ["required_hero_tavern_level", "hero_hall"],
    ["required_blacksmith_level", "blacksmith"],
  ] as const;
  for (const [key, building] of pairs) {
    const lvl = numOrNull(l[key]);
    if (lvl !== null) return { building, level: lvl };
  }
  return null;
}

function levelsTo(raw: RawLevel[], resource: Resource): StaticLevel[] {
  return raw.map((l, i) => ({
    level: num(l.level) || i + 1,
    cost: num(l.build_cost),
    resource,
    durationSec: num(l.build_time),
    thRequired: numOrNull(l.required_townhall),
    requires: requiresOf(l),
  }));
}

function levelsFrom(raw: RawLevel[], resource: Resource): StaticLevel[] {
  return raw.map((l, i) => {
    const prev = i > 0 ? raw[i - 1] : undefined;
    return {
      level: num(l.level) || i + 1,
      cost: prev ? num(prev.upgrade_cost) : 0,
      resource,
      durationSec: prev ? num(prev.upgrade_time) : 0,
      thRequired: numOrNull(l.required_townhall),
      requires: requiresOf(l),
    };
  });
}

export function normalizeClashKing(raw: Record<string, unknown>): Record<string, StaticItem> {
  const items: Record<string, StaticItem> = {};
  const add = (category: string, mode: "to" | "from" | "name") => {
    const list = raw[category];
    if (!Array.isArray(list)) return;
    for (const entry of list as RawItem[]) {
      if (typeof entry?._id !== "number" || typeof entry.name !== "string") continue;
      const resource = toResource(entry.upgrade_resource);
      const rawLevels = Array.isArray(entry.levels) ? (entry.levels as RawLevel[]) : [];
      const levels =
        mode === "to"
          ? levelsTo(rawLevels, resource)
          : mode === "from"
            ? levelsFrom(rawLevels, resource)
            : [];
      // First occurrence wins; IDs are global across villages in this source.
      items[String(entry._id)] ??= {
        id: entry._id,
        name: entry.name,
        category,
        village: toVillage(entry.village),
        levels,
      };
    }
  };
  TO_CATEGORIES.forEach((c) => add(c, "to"));
  FROM_CATEGORIES.forEach((c) => add(c, "from"));
  NAME_ONLY_CATEGORIES.forEach((c) => add(c, "name"));
  return items;
}
