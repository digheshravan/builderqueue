import { parseExport } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { expect, test } from "vitest";
import fixture from "../../../tests/fixtures/sample-export.json";
import { dashboardHelpers } from "../src/app/dashboard/helper-assignment";

function exportFixture(raw: unknown = fixture) {
  const parsed = parseExport(raw);
  if (!parsed.ok) throw new Error("Fixture must parse");
  return parsed.value;
}

const parsed = exportFixture();
const now = parsed.exportedAt;
const heroHall = parsed.jobs.find(({ itemId }) => itemId === 1000071)!;
const thrower = parsed.jobs.find(({ itemId }) => itemId === 4000132)!;
const lanes: StoredPlanLane[] = [heroHall, thrower].map((job) => ({
  id: `lane-${job.itemId}`,
  kind: job.laneKind!,
  slot: job.laneKind === "builder" ? 4 : 1,
  currentItemId: job.itemId,
  currentFromLevel: job.fromLevel,
  finishAt: job.finishAt,
  queue: [],
}));

test("shows both recurring assignments from the fixture and excludes Alchemist", () => {
  const helpers = dashboardHelpers(parsed, lanes, now);
  expect(helpers).toHaveLength(2);
  expect(helpers[0]).toMatchObject({
    itemId: 93000000,
    state: { level: 5, readyAt: now + 5252 },
    assignment: {
      upgrade: "Hero Hall",
      from: 12,
      to: 13,
      lane: { id: "lane-1000071", label: "Builder 4" },
      recurring: true,
      shiftEnd: null,
    },
  });
  expect(helpers[1]).toMatchObject({
    itemId: 93000001,
    state: { level: 4, readyAt: now + 5252 },
    assignment: { upgrade: "Thrower", lane: { label: "Laboratory" } },
  });
});

test("reads active shifts independently of recurrence and expires them from export time", () => {
  const withShift = exportFixture({
    ...fixture,
    buildings: fixture.buildings.map((building) =>
      building.data === heroHall.itemId
        ? { ...building, helper_recurrent: false, helper_timer: 750 }
        : building,
    ),
  });
  expect(dashboardHelpers(withShift, lanes, now + 600)[0]?.assignment).toMatchObject({
    upgrade: "Hero Hall",
    recurring: false,
    shiftEnd: now + 750,
  });
  expect(dashboardHelpers(withShift, lanes, now + 750)[0]?.assignment).toBeNull();
});

test("skips ambiguous assignments and avoids naming a lane when the match is duplicated", () => {
  const ambiguous = {
    ...parsed,
    jobs: [...parsed.jobs, { ...heroHall, itemId: 1000107 }],
  };
  expect(dashboardHelpers(ambiguous, lanes, now)[0]?.assignment).toBeNull();
  const duplicateLanes = [...lanes, { ...lanes[0]!, id: "duplicate" }];
  expect(dashboardHelpers(parsed, duplicateLanes, now)[0]?.assignment).toMatchObject({
    upgrade: "Hero Hall",
    lane: null,
  });
});

test("handles older, invalid, and finished helper input without guessing readiness", () => {
  expect(
    dashboardHelpers(null, [], now).every((helper) => !helper.state && !helper.assignment),
  ).toBe(true);
  const old = exportFixture({
    ...fixture,
    helpers: fixture.helpers.map(({ data, lvl }) => ({ data, lvl })),
    units: fixture.units.map((unit) =>
      unit.data === thrower.itemId ? { ...unit, helper_timer: "unknown" } : unit,
    ),
  });
  expect(dashboardHelpers(old, lanes, now)[1]?.state?.cooldownSec).toBeNull();
  expect(dashboardHelpers(old, lanes, now)[1]?.assignment?.shiftEnd).toBeNull();
  expect(dashboardHelpers(parsed, lanes, thrower.finishAt)[1]?.assignment).toBeNull();
});
