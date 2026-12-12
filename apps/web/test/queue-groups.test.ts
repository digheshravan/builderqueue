import { parseExport } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { expect, test } from "vitest";
import fixture from "../../../tests/fixtures/sample-export.json";
import { groupDashboardQueue } from "../src/app/dashboard/queue-groups";

const parsed = parseExport(fixture);
if (!parsed.ok) throw new Error("Fixture must parse");
const now = parsed.value.exportedAt;
function lane(kind: StoredPlanLane["kind"], slot: number): StoredPlanLane {
  return {
    id: `${kind}-${slot}`,
    kind,
    slot,
    queue: [],
    finishAt: null,
    currentItemId: null,
    currentFromLevel: null,
  };
}

test("shows six home builders and groups the two specialist lanes separately", () => {
  const lanes = [
    ...Array.from({ length: 7 }, (_, index) => lane("builder", index + 1)),
    lane("lab", 1),
    lane("pet", 1),
    lane("bb_builder", 1),
  ];
  const groups = groupDashboardQueue("home", lanes, parsed.value, now);
  expect(groups.builders.map(({ slot }) => slot)).toEqual([1, 2, 3, 4, 5, 6]);
  expect(groups.specialists.map(({ kind }) => kind)).toEqual(["lab", "pet"]);
  expect(groupDashboardQueue("builder", lanes, parsed.value, now).builders).toEqual([lanes.at(-1)]);
});

test("never shows an idle seventh main builder; preserves locked specialists", () => {
  const seventh = lane("builder", 7);
  const lab = lane("lab", 1);
  const pet = lane("pet", 1);
  expect(groupDashboardQueue("home", [seventh, lab, pet], null, now)).toEqual({
    builders: [],
    specialists: [],
  });
  // Main builders are at most six: the event builder is its own "goblin" lane.
  const known = { ...parsed.value, hutCount: 7 };
  expect(groupDashboardQueue("home", [seventh, lab, pet], known, now).builders).toEqual([]);
  expect(
    groupDashboardQueue("home", [{ ...lab, currentItemId: 4000132 }], null, now).specialists,
  ).toHaveLength(1);
});

test("shows a seventh builder lane that holds a running job or a queue", () => {
  // The fixture reports six huts but exports seven running home-builder jobs.
  const running = {
    ...lane("builder", 7),
    currentItemId: 1000108,
    currentFromLevel: 1,
    finishAt: now + 1,
  };
  expect(groupDashboardQueue("home", [running], parsed.value, now).builders).toEqual([running]);
  expect(groupDashboardQueue("home", [running], parsed.value, now + 1).builders).toEqual([]);
  const queued = { ...lane("builder", 7), queue: [{}] } as unknown as StoredPlanLane;
  expect(groupDashboardQueue("home", [queued], parsed.value, now).builders).toEqual([queued]);
});
