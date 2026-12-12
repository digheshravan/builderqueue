import { MAX_HOME_BUILDERS, type ParsedExport, type Village } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";

export function groupDashboardQueue(
  village: Village,
  lanes: readonly StoredPlanLane[],
  parsed: ParsedExport | null,
  now: number,
) {
  const builderKind = village === "builder" ? "bb_builder" : "builder";
  // Main home builders are at most six; the event builder is its own display-only lane. A
  // saved lane past six still shows while it holds a running job or a queue, so Telegram never
  // names a builder the site lacks.
  const homeLimit = MAX_HOME_BUILDERS;
  const builders = lanes.filter(
    (lane) =>
      lane.kind === builderKind &&
      (village === "builder" ||
        lane.slot <= homeLimit ||
        (lane.finishAt !== null && lane.finishAt > now) ||
        lane.queue.length > 0),
  );
  const specialists =
    village === "home" || village === "builder"
      ? lanes.filter((lane) => {
          const itemId =
            village === "builder"
              ? lane.kind === "bb_lab"
                ? 1000046
                : null
              : lane.kind === "lab"
                ? 1000007
                : lane.kind === "pet"
                  ? 1000068
                  : null;
          if (itemId === null) return false;
          return (
            parsed?.instances.some((item) => item.itemId === itemId && (item.level ?? 0) > 0) ||
            lane.currentItemId !== null ||
            lane.queue.length > 0
          );
        })
      : [];
  return { builders, specialists };
}
