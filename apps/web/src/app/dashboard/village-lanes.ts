import { dashboardStats, scheduleLane, visibleLanes, type Village } from "@builderqueue/core";
import type { AccountPlan } from "@builderqueue/db";
import { groupDashboardQueue } from "./queue-groups";

/**
 * The lanes and headline numbers of one village, as the dashboard shows them. Shared by every
 * planner tab so the village card reads the same whichever tab is open.
 */
export function villageLanes(
  plan: AccountPlan,
  village: Village,
  now: number,
  storedThLevel: number | null,
) {
  const hallLevel =
    village === "builder"
      ? (plan.parsed?.bhLevel ?? null)
      : (plan.parsed?.thLevel ?? storedThLevel);
  const lanes = visibleLanes(plan.lanes, plan.account.builderCount, now).filter((lane) =>
    village === "builder"
      ? (lane.kind === "bb_builder" || lane.kind === "bb_lab") &&
        (hallLevel !== null || lane.finishAt !== null || lane.queue.length > 0)
      : lane.kind !== "bb_builder" && lane.kind !== "bb_lab",
  );
  const groups = groupDashboardQueue(village, lanes, plan.parsed, now);
  const queueLanes = [...groups.builders, ...groups.specialists];
  const builders = groups.builders.map((lane) => ({ lane, ...scheduleLane(lane, now) }));
  const nextFreeAt = builders.length ? Math.min(...builders.map(({ freeAt }) => freeAt)) : null;
  return {
    hallLevel,
    lanes,
    groups,
    queueLanes,
    builders,
    nextFreeAt,
    stats: dashboardStats(queueLanes, now),
  };
}
