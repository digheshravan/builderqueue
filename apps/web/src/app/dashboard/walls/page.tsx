import { BUILDER_WALL_ID, HOME_WALL_ID, staticData, wallSummary } from "@builderqueue/core";
import { Suspense } from "react";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { AccountHeader } from "../account-header";
import { loadPlannerVillage } from "../planner-data";
import { PlannerUnavailable } from "../planner-unavailable";
import { upgradeArtwork } from "../upgrade-art";
import { WallPlanner } from "./wall-planner";

export const metadata = { title: "Walls · BuilderQueue" };

export default function WallsPage({ searchParams }: PageProps<"/dashboard/walls">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl min-h-[75vh] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
      <Suspense fallback={<PortalSkeleton page label="Loading walls" />}>
        <Walls searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Walls({ searchParams }: Pick<PageProps<"/dashboard/walls">, "searchParams">) {
  const { account, base } = await searchParams;
  const loaded = await loadPlannerVillage(account);
  if (!loaded) return <PlannerUnavailable />;
  const { plan, loot, now, timezone } = loaded;
  const village = base === "builder" ? "builder" : "home";
  const wallId = village === "builder" ? BUILDER_WALL_ID : HOME_WALL_ID;
  const summary = plan.parsed ? wallSummary(plan.parsed, staticData, village) : null;
  const lowest = summary ? Math.min(...summary.groups.map((g) => g.level)) : 0;
  const art = summary
    ? Object.fromEntries(
        Array.from({ length: summary.maxLevel - lowest + 1 }, (_, i) => lowest + i).map((level) => [
          level,
          upgradeArtwork(village, wallId, level),
        ]),
      )
    : {};

  return (
    <>
      <AccountHeader plan={plan} now={now} timezone={timezone} current="walls" village={village} />
      {summary ? (
        <WallPlanner
          summary={summary}
          art={art}
          // Saved loot balances are Home Village only.
          balances={
            village === "builder"
              ? { gold: null, elixir: null }
              : {
                  gold: loot?.balances.gold.amount ?? null,
                  elixir: loot?.balances.elixir.amount ?? null,
                }
          }
          builderBase={village === "builder"}
        />
      ) : (
        <PlannerUnavailable title="No walls in your export" />
      )}
    </>
  );
}
