import { expect, test } from "vitest";
import { staticData } from "../src/staticData";
import { planWalls, summarizeWalls, wallSummary } from "../src/walls";
import { parsedFixture } from "./fixture";

const M = 1_000_000;
const stepCost = { 15: 3 * M, 16: 4 * M, 17: 5 * M, 18: 6 * M, 19: 8 * M, 20: 10 * M };
const counts = { 14: 25, 19: 319, 20: 6 };

test("summarizes the fixture's walls by level", () => {
  const s = wallSummary(parsedFixture(), staticData);
  expect(s).not.toBeNull();
  expect(s!.total).toBe(350);
  expect(s!.groups.map(({ level, count }) => [level, count])).toEqual([
    [20, 6],
    [19, 319],
    [14, 25],
  ]);
  expect(s!.maxLevel).toBeGreaterThanOrEqual(20);
});

test("costs to max add up per level", () => {
  const s = summarizeWalls(counts, 20, stepCost);
  expect(s.groups.find((g) => g.level === 14)!.costToMax).toBe(36 * M);
  expect(s.groups.find((g) => g.level === 19)!.costToMax).toBe(10 * M);
  expect(s.totalToMax).toBe(25 * 36 * M + 319 * 10 * M);
  expect(s.maxed).toBe(6);
});

test("cheapest-first pays gold first, then elixir, one resource per wall", () => {
  const plan = planWalls(
    counts,
    20,
    stepCost,
    { gold: 250 * M, elixir: 100 * M },
    "cheapest-first",
  );
  expect(plan.steps).toEqual([
    { count: 25, from: 14, to: 15, gold: 75 * M, elixir: 0 },
    { count: 25, from: 15, to: 16, gold: 100 * M, elixir: 0 },
    { count: 25, from: 16, to: 17, gold: 75 * M, elixir: 50 * M },
    { count: 8, from: 17, to: 18, gold: 0, elixir: 48 * M },
  ]);
  expect(plan.left).toEqual({ gold: 0, elixir: 2 * M });
  expect(plan.after).toMatchObject({ 17: 17, 18: 8, 19: 319, 20: 6 });
});

test("max-first finishes the highest walls", () => {
  const plan = planWalls(counts, 20, stepCost, { gold: 250 * M, elixir: 105 * M }, "max-first");
  expect(plan.steps).toEqual([{ count: 35, from: 19, to: 20, gold: 250 * M, elixir: 100 * M }]);
  expect(plan.left).toEqual({ gold: 0, elixir: 5 * M });
});

test("no budget or nothing to upgrade plans nothing", () => {
  expect(planWalls(counts, 20, stepCost, { gold: 0, elixir: 0 }, "max-first").steps).toEqual([]);
  expect(
    planWalls({ 20: 5 }, 20, stepCost, { gold: M * 100, elixir: 0 }, "max-first").steps,
  ).toEqual([]);
});
