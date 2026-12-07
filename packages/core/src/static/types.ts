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
}

export interface StaticItem {
  id: number;
  name: string;
  category: string;
  village: Village;
  levels: StaticLevel[];
}

export interface StaticDataFile {
  source: { name: string; repo: string; path: string; commit: string; license: string };
  version: string;
  fetchedAt: string;
  items: Record<string, StaticItem>;
}
