import { expect, test } from "vitest";
import { boostedDuration, helperPrediction, potionPrediction } from "../src/speedups";

const H = 3600;

test("boosted duration handles windows, gaps and overlaps", () => {
  expect(boostedDuration(10 * H, [])).toBe(10 * H);
  expect(boostedDuration(10 * H, [{ start: 0, end: H, factor: 10 }])).toBe(H);
  expect(boostedDuration(20 * H, [{ start: 0, end: H, factor: 10 }])).toBe(11 * H);
  // overlap: fastest applies, no stacking
  expect(
    boostedDuration(30 * H, [
      { start: 0, end: H, factor: 10 },
      { start: 0, end: H, factor: 24 },
    ]),
  ).toBe(7 * H);
  expect(boostedDuration(0, [])).toBe(0);
});

test("a level 5 Apprentice saves 5 hours per daily shift", () => {
  // shifts at 2h and 26h; job needs 40h
  const r = helperPrediction(40 * H, { level: 5, firstAtSec: 2 * H });
  expect(r.sessions).toBe(2);
  expect(r.savedSec).toBe(10 * H);
});

test("a short job only gets part of a shift", () => {
  // Thrower case: 62702 s left, Lab Assistant L4 ready in 50617 s
  const r = helperPrediction(62702, { level: 4, firstAtSec: 50617 });
  expect(r.sessions).toBe(1);
  expect(Math.round(r.savedSec)).toBe(Math.round(((62702 - 50617) * 4) / 5));
});

test("an active shift counts before the next cycle", () => {
  const r = helperPrediction(10 * H, { level: 5, firstAtSec: 20 * H, activeUntilSec: H / 2 });
  expect(r.savedSec).toBe(2.5 * H);
});

test("helper with no level or idle job saves nothing", () => {
  expect(helperPrediction(0, { level: 5, firstAtSec: 0 }).savedSec).toBe(0);
  expect(helperPrediction(5 * H, { level: 0, firstAtSec: 0 }).savedSec).toBe(0);
});

test("builder potions save 9 hours each", () => {
  const r = potionPrediction(100 * H, "builder", 3);
  expect(r.savedSec).toBe(27 * H);
  expect(r.wasted).toBe(0);
});

test("research potions save 23 hours and flag waste", () => {
  expect(potionPrediction(100 * H, "research", 1).savedSec).toBe(23 * H);
  const r = potionPrediction(62702, "research", 2);
  expect(r.used).toBe(1);
  expect(r.wasted).toBe(1);
  expect(r.finishInSec).toBeCloseTo(62702 / 24);
});

test("potions on an idle lane are all wasted, and the count is capped at 5", () => {
  expect(potionPrediction(0, "pet", 2)).toMatchObject({ used: 0, wasted: 2, savedSec: 0 });
  expect(potionPrediction(1000 * H, "pet", 9).savedSec).toBe(5 * 23 * H);
});
