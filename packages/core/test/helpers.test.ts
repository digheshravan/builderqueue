import { expect, test } from "vitest";
import { helperProgress, helperSpeedsUpTimers } from "../src/helpers";
import { staticData } from "../src/staticData";
import { parsedFixture } from "./fixture";

test("only the Apprentice and Lab Assistant speed up timers; the Alchemist is level-only", () => {
  expect(helperSpeedsUpTimers(staticData, 93000000)).toBe(true);
  expect(helperSpeedsUpTimers(staticData, 93000001)).toBe(true);
  expect(helperSpeedsUpTimers(staticData, 93000002)).toBe(false);
});

test("fixture helpers: remaining levels and gems to max from ClashKing data", () => {
  const [apprentice, assistant, alchemist] = helperProgress(parsedFixture(), staticData);
  // Apprentice L5 of 8: levels 6, 7, 8 at 1,000 gems each.
  expect(apprentice).toMatchObject({
    name: "Builder's Apprentice",
    level: 5,
    maxLevel: 8,
    isMax: false,
    gemsToMax: 3000,
  });
  expect(apprentice!.steps.map((s) => [s.level, s.gems, s.thRequired])).toEqual([
    [6, 1000, 12],
    [7, 1000, 13],
    [8, 1000, 14],
  ]);
  // Lab Assistant L4 of 12: 4 × 750 + 4 × 1,000.
  expect(assistant).toMatchObject({ level: 4, maxLevel: 12, isMax: false, gemsToMax: 7000 });
  expect(assistant!.steps).toHaveLength(8);
  // Alchemist L7 is max: nothing left to buy.
  expect(alchemist).toMatchObject({
    name: "Alchemist",
    level: 7,
    maxLevel: 7,
    isMax: true,
    gemsToMax: 0,
    steps: [],
  });
});

test("a helper missing from the export is level 0 with every level still to buy", () => {
  const parsed = { ...parsedFixture(), helpers: [] };
  const alchemist = helperProgress(parsed, staticData)[2]!;
  expect(alchemist.level).toBe(0);
  expect(alchemist.steps[0]).toEqual({ level: 1, gems: 100, thRequired: 11 });
  expect(alchemist.gemsToMax).toBe(100 + 250 + 500 + 1000 + 1000 + 1500 + 1500);
});
