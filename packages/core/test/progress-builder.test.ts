import { expect, test } from "vitest";
import { BUILDER_PROGRESS_SECTIONS, villageProgress, type ProgressSection } from "../src/progress";
import { staticData } from "../src/staticData";
import { parsedFixture } from "./fixture";

const parsed = parsedFixture();
const sections = villageProgress(parsed, staticData, parsed.exportedAt, "builder");
const section = (key: ProgressSection["key"]) => sections.find((s) => s.key === key)!;
const group = (key: ProgressSection["key"], name: string) =>
  section(key).groups.find((g) => g.name === name)!;
const levels = (key: ProgressSection["key"], name: string) => {
  const g = group(key, name);
  return [g.rows.map((r) => r.level).sort((a, b) => a - b), g.cap];
};

// Oracle: the owner's Clash Ninja Builder Base tracker (BH10, docs/BUILDER_BASE.md). Hardcoded.
test("Builder Base sections like Clash Ninja, without Walls, Gear Ups, Planners or Stats", () => {
  expect(sections.map((s) => s.label)).toEqual(BUILDER_PROGRESS_SECTIONS.map((s) => s.label));
  expect(sections.map((s) => s.key)).toEqual([
    "defenses",
    "traps",
    "army",
    "resources",
    "troops",
    "heroes",
  ]);
  expect(section("defenses").groups.map((g) => g.name)).not.toContain("Wall");
});

test("every copy has its own row, capped by the Builder Hall", () => {
  expect(levels("defenses", "Cannon")).toEqual([[7, 7, 10], 10]);
  expect(levels("defenses", "Hidden Tesla")).toEqual([[2, 7, 9], 10]);
  expect(levels("defenses", "Firecrackers")).toEqual([[9, 10, 10, 10, 10], 10]);
  expect(levels("defenses", "X-Bow")).toEqual([[5], 5]);
  expect(levels("traps", "Spring Trap")).toEqual([[1, 1, 1, 3, 3, 3], 5]);
  expect(levels("traps", "Mega Mine")).toEqual([[1, 2, 6, 7], 10]);
  expect(levels("army", "Builder Barracks")).toEqual([[11], 12]);
  expect(levels("resources", "Elixir Collector")).toEqual([[7, 9, 10], 10]);
});

test("Clash Ninja's placements: Guard Post in Defenses, B.O.B Control in Army, altars left out", () => {
  expect(group("defenses", "Guard Post")).toBeDefined();
  expect(group("army", "B.O.B Control")).toBeDefined();
  expect(section("army").groups.map((g) => g.name)).not.toContain("Battle Machine");
  expect(
    section("heroes")
      .groups.map((g) => g.name)
      .sort(),
  ).toEqual(["Battle Copter", "Battle Machine"]);
});

test("remaining totals match Clash Ninja to the coin and second", () => {
  const rem = (key: ProgressSection["key"]) => section(key).remaining;
  expect(rem("defenses")).toMatchObject({
    costs: { builder_gold: 101_130_000 },
    durationSec: 17_852_400,
  });
  expect(rem("traps")).toMatchObject({
    costs: { builder_gold: 47_880_000 },
    durationSec: 12_756_600,
  });
  expect(rem("army")).toMatchObject({ costs: { builder_elixir: 3_000_000 }, durationSec: 432_000 });
  expect(rem("resources")).toMatchObject({
    costs: { builder_gold: 2_300_000 },
    durationSec: 907_200,
  });
  expect(rem("heroes").upgrades).toBe(0);
});

test("troops and heroes use one level scale: a late troop starts high", () => {
  // Static data numbers Hog Glider's levels 1–6; in game they are 15–20.
  expect(levels("troops", "Hog Glider")).toEqual([[15], 20]);
  expect(levels("troops", "Bomber")).toEqual([[20], 20]);
  expect(levels("heroes", "Battle Copter")).toEqual([[35], 35]);
  // Clash Ninja: 249M elixir and 30,024,000 s, including the locked Electrofire Wizard
  // (17→20: 15.6M, 1,641,600 s), which the export doesn't list and we don't show.
  expect(section("troops").remaining).toMatchObject({
    costs: { builder_elixir: 249_000_000 - 15_600_000 },
    durationSec: 30_024_000 - 1_641_600,
  });
});

test("the running O.T.T.O's Outpost upgrade is counted on its section tab", () => {
  expect(section("defenses").running).toBe(1);
  expect(group("defenses", "O.T.T.O's Outpost").rows[0]!.running).toMatchObject({ toLevel: 9 });
});

test("the Home Village is unchanged by default", () => {
  const home = villageProgress(parsed, staticData, parsed.exportedAt);
  expect(home[0]!.key).toBe("defenses");
  expect(home.map((s) => s.key)).toContain("guardians");
});

test("Builder Base walls: 80 at L7 and 100 at L10, 192M to max like Clash Ninja", async () => {
  const { wallSummary } = await import("../src/walls");
  const walls = wallSummary(parsed, staticData, "builder")!;
  expect(walls).toMatchObject({ total: 180, maxLevel: 10, maxed: 100, totalToMax: 192_000_000 });
  expect(walls.groups.map((g) => [g.level, g.count])).toEqual([
    [10, 100],
    [7, 80],
  ]);
});
