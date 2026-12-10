import { helperPrediction, staticData, visibleLanes } from "@builderqueue/core";
import { Suspense } from "react";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { laneLabel } from "@/lib/labels";
import { dashboardHelpers } from "../helper-assignment";
import { PlannerHeader } from "../planner-header";
import { loadPlannerVillage } from "../planner-data";
import { PlannerUnavailable } from "../planner-unavailable";
import { upgradeArtwork } from "../upgrade-art";
import { SpeedupsView, type HelperCard, type SpeedupLane } from "./speedups-view";

export const metadata = { title: "Speed-ups · BuilderQueue" };

export default function SpeedupsPage({ searchParams }: PageProps<"/dashboard/speedups">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl min-h-[75vh] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
      <Suspense fallback={<PortalSkeleton page label="Loading speed-ups" />}>
        <Speedups searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Speedups({ searchParams }: Pick<PageProps<"/dashboard/speedups">, "searchParams">) {
  const { account } = await searchParams;
  const village = await loadPlannerVillage(account);
  if (!village) return <PlannerUnavailable />;
  const { plan, now, timezone } = village;

  const lanes = visibleLanes(plan.lanes, plan.account.builderCount, now)
    .filter((l) => l.kind === "builder" || l.kind === "lab" || l.kind === "pet")
    .sort((a, b) => a.kind.localeCompare(b.kind) || a.slot - b.slot);
  const rows: SpeedupLane[] = lanes.map((l) => {
    const running = l.finishAt !== null && l.finishAt > now && l.currentItemId !== null;
    return {
      id: l.id,
      kind: l.kind as SpeedupLane["kind"],
      label: laneLabel(l.kind, l.slot),
      upgrade: running ? staticData.nameOf(l.currentItemId!).name : null,
      toLevel: running && l.currentFromLevel !== null ? l.currentFromLevel + 1 : null,
      finishAt: running ? l.finishAt : null,
      remainingSec: running ? l.finishAt! - now : 0,
      art: running ? upgradeArtwork("home", l.currentItemId!, l.currentFromLevel) : null,
    };
  });

  const helpers: HelperCard[] = dashboardHelpers(plan.parsed, lanes, now).map((h) => {
    const level = h.state?.level ?? 0;
    const firstAtSec =
      h.state && h.state.cooldownSec !== null ? Math.max(0, h.state.readyAt - now) : null;
    const assignedLaneId = h.assignment?.lane?.id ?? null;
    return {
      itemId: h.itemId,
      name: h.name,
      portrait: h.portrait,
      kind: h.kind,
      level,
      readyAt: firstAtSec === null ? null : now + firstAtSec,
      assignedLaneId,
      predictions:
        firstAtSec === null || level <= 0
          ? {}
          : Object.fromEntries(
              rows
                .filter((r) => r.kind === h.kind)
                .map((r) => {
                  const shiftEnd = r.id === assignedLaneId ? h.assignment?.shiftEnd : null;
                  return [
                    r.id,
                    helperPrediction(r.remainingSec, {
                      level,
                      firstAtSec,
                      activeUntilSec: shiftEnd ? Math.max(0, shiftEnd - now) : undefined,
                    }),
                  ];
                }),
            ),
    };
  });

  return (
    <>
      <PlannerHeader
        accountId={plan.account.id}
        nickname={plan.account.nickname}
        title="Speed-ups"
        current="speedups"
        exportedAt={plan.parsed?.exportedAt ?? null}
        timezone={timezone}
      />
      {plan.parsed ? (
        <SpeedupsView lanes={rows} helpers={helpers} now={now} timezone={timezone} />
      ) : (
        <PlannerUnavailable title="Import a village export to predict speed-ups" />
      )}
    </>
  );
}
