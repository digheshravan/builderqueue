import { describe, expect, test } from "vitest";
import {
  laneAvailability,
  orderVillages,
  type Village,
  type VillageLane,
} from "../src/app/dashboard/village-availability";

function lane(
  id: string,
  finishAt: number | null,
  kind: VillageLane["kind"] = "builder",
): VillageLane {
  return { id, kind, slot: 1, finishAt, queued: 0, helperName: null };
}

function village(id: string, nickname: string, lanes: VillageLane[]): Village {
  return { id, tag: "#TAG", nickname, lanes, townHall: null, verified: false, exportedAt: null };
}

describe("village availability", () => {
  test("sorts by the next home builder, including ready ties and accounts without home builders", () => {
    const villages = [
      village("lab", "Lab only", [lane("lab-only", null, "lab")]),
      village("slow", "With idle lab", [lane("slow-builder", 190), lane("idle-lab", null, "lab")]),
      village("soon", "Next", [lane("late-builder", 200), lane("soon-builder", 130)]),
      village("ready-b", "Ready B", [lane("elapsed-builder", 99)]),
      village("ready-a", "Ready A", [lane("empty-builder", null)]),
    ];
    expect(orderVillages(villages, 100).map(({ village, next }) => [village.id, next?.id])).toEqual(
      [
        ["ready-a", "empty-builder"],
        ["ready-b", "elapsed-builder"],
        ["soon", "soon-builder"],
        ["slow", "slow-builder"],
        ["lab", undefined],
      ],
    );
  });

  test.each([
    [
      "fills from the export timestamp",
      lane("builder", 200),
      0,
      100,
      { status: "timed", progress: 50 },
    ],
    ["is empty before the export", lane("builder", 200), 100, 90, { status: "timed", progress: 0 }],
    ["keeps a timer without a baseline", lane("builder", 200), null, 100, { status: "timed" }],
    ["ignores a baseline after the finish", lane("builder", 200), 201, 100, { status: "timed" }],
    ["becomes ready at the saved finish", lane("builder", 200), null, 200, { status: "ready" }],
    ["distinguishes idle lanes", lane("builder", null), 0, 200, { status: "ready" }],
    [
      "distinguishes an unknown helper cooldown",
      lane("helper", null, "helper"),
      0,
      200,
      { status: "unknown" },
    ],
  ] as const)("%s", (_name, input, exportedAt, now, expected) => {
    expect(laneAvailability(input, exportedAt, now)).toEqual(expected);
  });
});
