import type { ParsedExport, Village } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";

export function groupDashboardQueue(
  village: Village,
  lanes: readonly StoredPlanLane[],
  parsed: ParsedExport | null,
) {
  const builderKind = village === "builder" ? "bb_builder" : "builder";
  // An extra job or an increased configured count can create a saved seventh lane.
  // Only a seventh exported hut confirms it for this view.
  const homeLimit = Math.min(7, Math.max(6, parsed?.hutCount ?? 0));
  const builders = lanes.filter(
    (lane) => lane.kind === builderKind && (village === "builder" || lane.slot <= homeLimit),
  );
  const specialists =
    village === "home"
      ? lanes.filter((lane) => {
          if (lane.kind !== "lab" && lane.kind !== "pet") return false;
          const itemId = lane.kind === "lab" ? 1000007 : 1000068;
          return (
            parsed?.instances.some((item) => item.itemId === itemId && (item.level ?? 0) > 0) ||
            lane.currentItemId !== null ||
            lane.queue.length > 0
          );
        })
      : [];
  return { builders, specialists };
}
