import type { Resource, StaticItem, StaticLevel, Village } from "./types";

/**
 * Normalises ClashKingAssets `assets/static_data.json` into our StaticItem shape.
 *
 * Source conventions differ by category:
 * - buildings / traps: `levels[i]` holds the cost and time to REACH that level (`build_cost`, `build_time`).
 * - troops / spells / heroes / pets / guardians: `levels[i]` holds the cost and time to upgrade
 *   FROM that level to the next (`upgrade_cost`, `upgrade_time`; the max level has 0).
 *   Requirements (`required_townhall`, `required_lab_level`, ...) sit on the level they unlock.
 * - helpers: `levels[i].upgrade_cost` is the gem cost to REACH that level (level 1 can be free),
 *   with `boost_multiplier` (0 for helpers that don't speed up timers, e.g. the Alchemist).
 * We normalise everything to "cost/time to reach level L".
 */

const TO_CATEGORIES = ["buildings", "traps"] as const;
const FROM_CATEGORIES = ["troops", "spells", "heroes", "pets", "guardians"] as const;
const NAME_ONLY_CATEGORIES = ["equipment"] as const;

type RawLevel = Record<string, unknown>;
interface RawItem {
  _id?: unknown;
  name?: unknown;
  type?: unknown;
  production_building?: unknown;
  seasonal_defenses?: unknown;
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

/** Supercharge data sits on a building's max level: `{ upgrade_resource, required_townhall, levels }`. */
function superchargeOf(raw: RawLevel[]): StaticItem["supercharge"] {
  for (const l of [...raw].reverse()) {
    const sc = l.supercharge as Record<string, unknown> | undefined;
    if (!sc || !Array.isArray(sc.levels)) continue;
    const levels = (sc.levels as RawLevel[]).map((x, i) => ({
      level: num(x.level) || i + 1,
      cost: num(x.build_cost),
      durationSec: num(x.build_time),
    }));
    if (levels.length)
      return {
        resource: toResource(sc.upgrade_resource),
        thRequired: numOrNull(sc.required_townhall),
        levels,
      };
  }
  return undefined;
}

function levelsHelper(raw: RawLevel[], resource: Resource): StaticLevel[] {
  return raw.map((l, i) => ({
    level: num(l.level) || i + 1,
    cost: num(l.upgrade_cost),
    resource,
    durationSec: 0,
    thRequired: numOrNull(l.required_townhall),
    requires: null,
    boost: num(l.boost_multiplier),
  }));
}

export function normalizeClashKing(raw: Record<string, unknown>): Record<string, StaticItem> {
  const items: Record<string, StaticItem> = {};
  const add = (category: string, mode: "to" | "from" | "helper" | "name") => {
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
            : mode === "helper"
              ? levelsHelper(rawLevels, resource)
              : [];
      const group =
        typeof entry.type === "string"
          ? entry.type
          : typeof entry.production_building === "string"
            ? entry.production_building
            : undefined;
      // First occurrence wins; IDs are global across villages in this source.
      items[String(entry._id)] ??= {
        id: entry._id,
        name: entry.name,
        category,
        village: toVillage(entry.village),
        ...(group ? { group } : {}),
        ...(mode === "to" && superchargeOf(rawLevels)
          ? { supercharge: superchargeOf(rawLevels) }
          : {}),
        levels,
      };
      if (Array.isArray(entry.seasonal_defenses)) addCrafted(entry.seasonal_defenses as RawItem[]);
    }
  };
  // Crafted Defenses (Crafting Station): each defense has modules with their own levels.
  const addCrafted = (defenses: RawItem[]) => {
    for (const def of defenses) {
      if (typeof def?._id !== "number" || typeof def.name !== "string") continue;
      items[String(def._id)] ??= {
        id: def._id,
        name: def.name,
        category: "crafted_defenses",
        village: "home",
        levels: [],
      };
      const modules = Array.isArray((def as { modules?: unknown }).modules)
        ? ((def as { modules: RawItem[] }).modules)
        : [];
      for (const m of modules) {
        if (typeof m?._id !== "number" || typeof m.name !== "string") continue;
        const raw = Array.isArray(m.levels) ? (m.levels as RawLevel[]) : [];
        items[String(m._id)] ??= {
          id: m._id,
          name: m.name,
          category: "crafted_modules",
          village: "home",
          parentId: def._id,
          levels: levelsTo(raw, toResource(m.upgrade_resource)),
        };
      }
    }
  };
  TO_CATEGORIES.forEach((c) => add(c, "to"));
  FROM_CATEGORIES.forEach((c) => add(c, "from"));
  add("helpers", "helper");
  NAME_ONLY_CATEGORIES.forEach((c) => add(c, "name"));
  return items;
}
