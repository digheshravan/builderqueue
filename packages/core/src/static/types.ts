export type Resource =
  | "gold"
  | "elixir"
  | "dark_elixir"
  | "builder_gold"
  | "builder_elixir"
  | "gems"
  | "ore"
  | "unknown";

export type Village = "home" | "builder";

/** Cost and time to reach `level` from `level - 1`. */
export interface StaticLevel {
  level: number;
  cost: number;
  resource: Resource;
  durationSec: number;
  thRequired: number | null;
  /** Non-TH gate, e.g. Laboratory or Pet House level (see OPEN_QUESTIONS #10). */
  requires: {
    building: "laboratory" | "pet_house" | "hero_hall" | "blacksmith";
    level: number;
  } | null;
  /** Helpers only: speed multiplier from the source (`boost_multiplier`); 0 = doesn't speed up timers. */
  boost?: number;
}

export interface StaticItem {
  id: number;
  name: string;
  category: string;
  village: Village;
  /** Source sub-type: building `type` (Defense, Army, Resource, Wall, Worker…) or troop
   * `production_building` (Barracks, Dark Barracks, Workshop, Squad Barracks). */
  group?: string;
  /** Crafted Defense modules only: the Crafted Defense they belong to. */
  parentId?: number;
  /** Buildings only: supercharge levels available once the building is at its max level. */
  supercharge?: {
    resource: Resource;
    thRequired: number | null;
    /** Cost and time to reach each supercharge level (1, 2, …). */
    levels: { level: number; cost: number; durationSec: number }[];
  };
  levels: StaticLevel[];
}

export interface StaticDataFile {
  source: { name: string; repo: string; path: string; commit: string; license: string };
  version: string;
  fetchedAt: string;
  items: Record<string, StaticItem>;
}
