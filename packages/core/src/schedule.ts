import { MAX_HOME_BUILDERS } from "./lanes";
import type { Resource } from "./static/types";
import type { LaneKind } from "./types";

export const DAY_SEC = 86_400;

/** Event builders and their legacy seventh-slot rows can only display existing work. */
export function canPlanLane(lane: { kind: string; slot: number }): boolean {
  return (
    lane.kind !== "helper" &&
    lane.kind !== "goblin" &&
    (lane.kind !== "builder" || lane.slot <= MAX_HOME_BUILDERS)
  );
}

export interface PlannedItem {
  id: string;
  durationSec: number;
  cost: number;
  resource: Resource;
}

/** A stored lane with its queued items in queue order. Times are UTC epoch seconds. */
export interface PlanLane<T extends PlannedItem = PlannedItem> {
  kind: LaneKind;
  slot: number;
  finishAt: number | null;
  queue: T[];
}

export interface Segment<T> {
  item: T;
  startAt: number;
  endAt: number;
}

export interface LaneSchedule<T> {
  /** When the current job ends; `now` if the lane is idle or the job is done. */
  freeAt: number;
  idle: boolean;
  segments: Segment<T>[];
  /** When everything current and queued is done. */
  endAt: number;
}

/** Assumes each queued item starts the moment the lane frees. */
export function scheduleLane<T extends PlannedItem>(
  lane: PlanLane<T>,
  now: number,
): LaneSchedule<T> {
  const idle = lane.finishAt === null || lane.finishAt <= now;
  const freeAt = idle ? now : lane.finishAt!;
  let at = freeAt;
  const segments = lane.queue.map((item) => {
    const segment = { item, startAt: at, endAt: at + item.durationSec };
    at = segment.endAt;
    return segment;
  });
  return { freeAt, idle, segments, endAt: at };
}

/**
 * Which lanes to show. Lanes are never deleted, so a lowered builder count hides spare idle
 * builder lanes; busy or queued lanes always show.
 */
export function visibleLanes<
  T extends Pick<PlanLane, "kind" | "slot" | "finishAt"> & { queue: readonly unknown[] },
>(lanes: readonly T[], builderCount: number, now: number): T[] {
  const builders = lanes.filter((l) => l.kind === "builder").sort((a, b) => a.slot - b.slot);
  const inUse = new Set(
    builders.filter((l) => l.queue.length > 0 || (l.finishAt !== null && l.finishAt > now)),
  );
  let spare = Math.max(0, Math.min(MAX_HOME_BUILDERS, builderCount) - inUse.size);
  const shown = new Set<T>(inUse);
  for (const lane of builders) {
    if (lane.slot <= MAX_HOME_BUILDERS && !inUse.has(lane) && spare > 0) {
      shown.add(lane);
      spare -= 1;
    }
  }
  // The event builder shows only while the latest export has it running.
  return lanes.filter(
    (l) =>
      (l.kind !== "builder" || shown.has(l)) &&
      (l.kind !== "goblin" || (l.finishAt !== null && l.finishAt > now)),
  );
}

export interface DashboardStats {
  /** Seconds until a home builder is free; 0 = one is free now; null = no builder lanes. */
  nextBuilderFreeSec: number | null;
  queuedLanes: number;
  totalLanes: number;
  /** Cost of queued items that start within the window, per resource. */
  loot: Partial<Record<Resource, number>>;
  /** Unplanned home-builder time over the next 7 days. */
  idleBuilderSec: number;
}

export function dashboardStats(
  lanes: readonly PlanLane[],
  now: number,
  windowSec: number = 14 * DAY_SEC,
): DashboardStats {
  const work = lanes.filter((l) => l.kind !== "helper");
  const weekEnd = now + 7 * DAY_SEC;
  let nextBuilderFreeSec: number | null = null;
  let idleBuilderSec = 0;
  const loot: DashboardStats["loot"] = {};
  for (const lane of work) {
    const s = scheduleLane(lane, now);
    for (const { item, startAt } of s.segments) {
      if (startAt < now + windowSec) loot[item.resource] = (loot[item.resource] ?? 0) + item.cost;
    }
    if (lane.kind !== "builder") continue;
    const wait = s.freeAt - now;
    nextBuilderFreeSec = nextBuilderFreeSec === null ? wait : Math.min(nextBuilderFreeSec, wait);
    idleBuilderSec += Math.max(0, weekEnd - s.endAt);
  }
  return {
    nextBuilderFreeSec,
    queuedLanes: work.filter((l) => l.queue.length > 0).length,
    totalLanes: work.length,
    loot,
    idleBuilderSec,
  };
}
