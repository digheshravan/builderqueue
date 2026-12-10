import type { ParsedExport, Village } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";

export function groupDashboardQueue(
  village: Village,
  lanes: readonly StoredPlanLane[],
  parsed: ParsedExport | null,
) {
  const builderKind = village === "builder" ? "bb_builder" : "builder";
  // An increased configured count can create an idle saved seventh lane. Show it only when
  // a seventh exported hut confirms it, or when it holds a running job or a queue: reminders
  // are planned for those, so hiding them would make Telegram name a builder the site lacks.
  const homeLimit = Math.min(7, Math.max(6, parsed?.hutCount ?? 0));
  const builders = lanes.filter(
    (lane) =>
      lane.kind === builderKind &&
      (village === "builder" ||
        lane.slot <= homeLimit ||
        lane.currentItemId !== null ||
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
