import { staticData, type ParsedExport } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { laneLabel } from "../../lib/labels";

const knownHelpers = [
  {
    itemId: 93000000,
    name: "Builder’s Apprentice",
    kind: "builder",
    portrait: "https://assets.clashk.ing/helpers/builder_s_apprentice/portrait.webp",
  },
  {
    itemId: 93000001,
    name: "Lab Assistant",
    kind: "lab",
    portrait: "https://assets.clashk.ing/helpers/lab_assistant.webp",
  },
] as const;

export function dashboardHelpers(
  parsed: ParsedExport | null,
  lanes: readonly StoredPlanLane[],
  now: number,
) {
  return knownHelpers.map((helper) => {
    const state = parsed?.helpers.find(({ itemId }) => itemId === helper.itemId);
    if (!parsed || !state) return { ...helper, state, assignment: null };

    const candidates = parsed.jobs.filter(
      (job) => job.village === "home" && job.laneKind === helper.kind && job.finishAt > now,
    );
    const active = candidates.filter(
      (job) => job.helperTimerSec && parsed.exportedAt + job.helperTimerSec > now,
    );
    const assigned = active.length ? active : candidates.filter((job) => job.flags.helperRecurrent);
    const job = assigned.length === 1 ? assigned[0] : null;
    if (!job) return { ...helper, state, assignment: null };

    const compatible = lanes.filter(
      (lane) =>
        lane.kind === helper.kind &&
        lane.currentItemId === job.itemId &&
        lane.currentFromLevel === job.fromLevel &&
        lane.finishAt === job.finishAt,
    );
    const lane = compatible.length === 1 ? compatible[0] : null;
    return {
      ...helper,
      state,
      assignment: {
        upgrade: staticData.nameOf(job.itemId).name,
        from: job.fromLevel,
        to: job.toLevel,
        lane: lane ? { id: lane.id, label: laneLabel(lane.kind, lane.slot) } : null,
        shiftEnd:
          active.length === 1
            ? Math.min(parsed.exportedAt + job.helperTimerSec!, job.finishAt)
            : null,
        recurring: job.flags.helperRecurrent,
      },
    };
  });
}
