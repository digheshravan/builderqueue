import { describe, expect, test } from "vitest";
import { buildLanes } from "../src/lanes";
import {
  dashboardStats,
  DAY_SEC,
  scheduleLane,
  canPlanLane,
  visibleLanes,
  type PlanLane,
} from "../src/schedule";
import { staticData } from "../src/staticData";
import { parsedFixture } from "./fixture";

const parsed = parsedFixture();
const now = parsed.exportedAt;
const lanes = (): PlanLane[] =>
  buildLanes(parsed, staticData).lanes.map((l) => ({
    kind: l.kind,
    slot: l.slot,
    finishAt: l.current?.finishAt ?? null,
    queue: [],
  }));
const item = (id: string, durationSec: number, cost = 100) =>
  ({ id, durationSec, cost, resource: "gold" }) as const;

describe("scheduleLane", () => {
  test("chains queued items after the current job", () => {
    const lane = { ...lanes()[0]!, queue: [item("a", 100), item("b", 50)] };
    const s = scheduleLane(lane, now);
    expect(s.segments.map((x) => [x.startAt, x.endAt])).toEqual([
      [lane.finishAt!, lane.finishAt! + 100],
      [lane.finishAt! + 100, lane.finishAt! + 150],
    ]);
  });

  test("a finished or empty lane starts now", () => {
    for (const finishAt of [null, now - 1]) {
      const s = scheduleLane({ kind: "builder", slot: 1, finishAt, queue: [item("a", 10)] }, now);
      expect(s).toMatchObject({ idle: true, freeAt: now, endAt: now + 10 });
    }
  });
});

describe("dashboardStats", () => {
  test("fixture with nothing queued", () => {
    const stats = dashboardStats(lanes(), now);
    const first = lanes().find((l) => l.kind === "builder")!;
    expect(stats.nextBuilderFreeSec).toBe(first.finishAt! - now);
    expect(stats.queuedLanes).toBe(0);
    expect(stats.totalLanes).toBe(lanes().filter((l) => l.kind !== "helper").length);
    const idle = lanes()
      .filter((l) => l.kind === "builder")
      .reduce((sum, l) => sum + Math.max(0, now + 7 * DAY_SEC - l.finishAt!), 0);
    expect(stats.idleBuilderSec).toBe(idle);
  });

  test("loot counts only items that start inside the window; queues reduce idle time", () => {
    const ls = lanes();
    ls[0] = { ...ls[0]!, queue: [item("a", 20 * DAY_SEC, 5), item("b", DAY_SEC, 7)] };
    const stats = dashboardStats(ls, now);
    expect(stats.loot).toEqual({ gold: 5 });
    expect(stats.queuedLanes).toBe(1);
    expect(stats.idleBuilderSec).toBeLessThan(dashboardStats(lanes(), now).idleBuilderSec);
  });
});

test("only permanent builders can accept new queue entries", () => {
  expect(canPlanLane({ kind: "builder", slot: 6 })).toBe(true);
  expect(canPlanLane({ kind: "builder", slot: 7 })).toBe(false);
  expect(canPlanLane({ kind: "goblin", slot: 1 })).toBe(false);
});

describe("visibleLanes", () => {
  const builders = (l: PlanLane[]) => l.filter((x) => x.kind === "builder").length;

  test("hides spare idle builder lanes but never busy or queued ones", () => {
    const idle = (slot: number): PlanLane => ({ kind: "builder", slot, finishAt: null, queue: [] });
    const busy = builders(lanes());
    const all = [...lanes(), idle(busy + 1), idle(busy + 2)];
    // Main builders are capped at six, but a busy or queued lane always shows.
    expect(builders(visibleLanes(all, 9, now))).toBe(Math.max(busy, 6));
    expect(builders(visibleLanes(all, 3, now))).toBe(busy);
    const queued = [...lanes(), idle(busy + 1), { ...idle(busy + 2), queue: [item("a", 1)] }];
    expect(
      visibleLanes(queued, 6, now).some((l) => l.kind === "builder" && l.slot === busy + 2),
    ).toBe(true);
  });

  test("the goblin lane shows only while it has a job", () => {
    const goblin = (finishAt: number | null): PlanLane => ({
      kind: "goblin",
      slot: 1,
      finishAt,
      queue: [],
    });
    expect(visibleLanes([goblin(now + 60)], 6, now)).toHaveLength(1);
    expect(visibleLanes([goblin(now)], 6, now)).toHaveLength(0);
    expect(visibleLanes([goblin(now - 1)], 6, now)).toHaveLength(0);
    expect(visibleLanes([goblin(null)], 6, now)).toHaveLength(0);
  });
});
