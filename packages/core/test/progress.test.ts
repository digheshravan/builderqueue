import { expect, test } from "vitest";
import { villageProgress, type ProgressSection } from "../src/progress";
import { staticData } from "../src/staticData";
import { parsedFixture } from "./fixture";

const parsed = parsedFixture();
const sections = villageProgress(parsed, staticData, parsed.exportedAt);
const section = (key: ProgressSection["key"]) => sections.find((s) => s.key === key)!;
const group = (key: ProgressSection["key"], name: string) =>
  section(key).groups.find((g) => g.name === name)!;
const levels = (key: ProgressSection["key"], name: string) =>
  group(key, name).rows.map((r) => [r.level, r.count, group(key, name).cap]);

// Oracle: the user's Clash Ninja tracker for this export (TH19). Hardcoded, never derived.
test("level / Town Hall max matches the Clash Ninja tracker", () => {
  const copies = (n: number, level: number, cap: number) => Array(n).fill([level, 1, cap]);
  // Every copy is its own row, even at the same level.
  expect(levels("defenses", "Air Defense")).toEqual([[1, 1, 17], ...copies(4, 16, 17)]);
  expect(levels("defenses", "Air Sweeper")).toEqual(copies(2, 7, 7));
  expect(levels("defenses", "Multi-Archer Tower")).toEqual(copies(3, 4, 5));
  expect(levels("defenses", "Builder's Hut")).toEqual(copies(5, 8, 9));
  expect(levels("defenses", "Ricochet Cannon")).toEqual(copies(3, 4, 5));
  expect(levels("defenses", "Hidden Tesla")).toEqual(copies(5, 17, 18));
  expect(levels("defenses", "Spell Tower")).toEqual(copies(2, 4, 4));
  expect(levels("defenses", "Wizard Tower")).toEqual(copies(2, 17, 17));
  expect(levels("defenses", "X-Bow")).toEqual(copies(4, 13, 14));
  expect(levels("army", "Army Camp")).toEqual(copies(4, 14, 14));
  expect(levels("guardians", "Longshot")).toEqual([[5, 1, 5]]);
  expect(levels("guardians", "Smasher")).toEqual([[5, 1, 10]]);
  expect(levels("squads", "Barch Squad")).toEqual([[1, 1, 3]]);
  expect(levels("squads", "Giant Wizard Squad")).toEqual([[1, 1, 3]]);
  expect(levels("equipment", "Barbarian Puppet")).toEqual([[18, 1, 18]]);
});

test("remaining costs match the Clash Ninja tracker", () => {
  expect(section("defenses").remaining.costs).toEqual({ gold: 764_350_000 });
  expect(section("guardians").remaining.costs).toEqual({ elixir: 130_000_000 });
  expect(section("crafted").remaining.costs).toEqual({
    gold: 205_000_000,
    elixir: 174_000_000,
    dark_elixir: 1_805_000,
  });
});

test("tab numbers count upgrades in progress: Defenses 4, Army 1, Resources 2", () => {
  expect(section("defenses").running).toBe(4);
  expect(section("army").running).toBe(1);
  expect(section("resources").running).toBe(2);
  // Hero Hall 12 → 13 is in Army; both Elixir Storages at 19 are upgrading.
  expect(group("army", "Hero Hall").rows[0]!.running?.toLevel).toBe(13);
  expect(group("resources", "Elixir Storage").rows.filter((r) => r.running)).toHaveLength(2);
});

test("running upgrades don't count their paid level as remaining", () => {
  const mgt = group("defenses", "Multi-Gear Tower");
  expect(mgt.rows[0]).toMatchObject({ level: 3, running: { toLevel: 4 }, steps: [] });
  expect(mgt.remaining.upgrades).toBe(0);
});

test("sections: work left first, maxed after; no Forge, Walls or Stats", () => {
  const names = section("defenses").groups.map((g) => g.name);
  expect(names.indexOf("X-Bow")).toBeLessThan(names.indexOf("Air Sweeper"));
  expect(names).not.toContain("Wall");
  expect(sections.map((s) => s.key)).not.toContain("forge");
  expect(sections.map((s) => s.key)).not.toContain("walls");
  expect(sections.map((s) => s.key)).not.toContain("stats");
});

test("traps: each trap is its own row", () => {
  expect(group("traps", "Bomb").rows.map((r) => r.level)).toEqual([13, 13, 13, 13, 13, 14, 14, 14]);
});

test("crafted defenses list every module under its defense", () => {
  const crafted = section("crafted").groups;
  expect(crafted).toHaveLength(9);
  expect(crafted.find((g) => g.name === "Hero Hunter Damage")).toMatchObject({
    subgroup: "Hero Hunter",
    cap: 10,
    rows: [{ level: 7, count: 1 }],
  });
});

test("unknown equipment is kept, named Unknown, and listed last", () => {
  const eq = section("equipment").groups;
  expect(eq.at(-1)).toMatchObject({ known: false, name: "Unknown (ID 90000063)", cap: null });
});

// Oracle (Clash Ninja, supercharges shown): 7 supercharge types in Defenses — Bomb Tower,
// Firespitter, Inferno Tower, Monolith, Mortar, Revenge Tower, Super Wizard Tower.
test("supercharges: maxed superchargeable defenses list both supercharge levels", () => {
  const sc = section("defenses").supercharge;
  expect(sc.types).toBe(7);
  const names = section("defenses")
    .groups.filter((g) => g.supercharge.upgrades > 0)
    .map((g) => g.name)
    .sort();
  expect(names).toEqual([
    "Bomb Tower",
    "Firespitter",
    "Inferno Tower",
    "Monolith",
    "Mortar",
    "Revenge Tower",
    "Super Wizard Tower",
  ]);
  // Bomb Tower ×2 at 13/13: 6M (2d 12h) then 3M (4d), matching Clash Ninja.
  const bt = group("defenses", "Bomb Tower");
  expect(bt.rows).toHaveLength(2);
  expect(bt.rows[0]!.supercharge).toEqual([
    { level: 1, costs: { gold: 6_000_000 }, durationSec: 216_000 },
    { level: 2, costs: { gold: 3_000_000 }, durationSec: 345_600 },
  ]);
  // Supercharges never change the regular totals.
  expect(section("defenses").remaining.costs).toEqual({ gold: 764_350_000 });
  // Not at max → no supercharge (X-Bow isn't superchargeable anyway; Air Defense 16/17 isn't max).
  expect(group("defenses", "Air Defense").rows.every((r) => r.supercharge.length === 0)).toBe(true);
});
