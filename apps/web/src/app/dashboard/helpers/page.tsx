import { helperProgress, staticData } from "@builderqueue/core";
import { Suspense } from "react";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { AccountHeader } from "../account-header";
import { loadPlannerVillage } from "../planner-data";
import { PlannerUnavailable } from "../planner-unavailable";
import { HelperLevels } from "./helper-levels";

export const metadata = { title: "Helpers · BuilderQueue" };

export default function HelpersPage({ searchParams }: PageProps<"/dashboard/helpers">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl min-h-[75vh] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
      <Suspense fallback={<PortalSkeleton page label="Loading helpers" />}>
        <Helpers searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Helpers({ searchParams }: Pick<PageProps<"/dashboard/helpers">, "searchParams">) {
  const { account } = await searchParams;
  const village = await loadPlannerVillage(account);
  if (!village) return <PlannerUnavailable />;
  const { plan, now, timezone } = village;

  return (
    <>
      <AccountHeader plan={plan} now={now} timezone={timezone} current="helpers" />
      {plan.parsed ? (
        <HelperLevels helpers={helperProgress(plan.parsed, staticData)} />
      ) : (
        <PlannerUnavailable title="Import a village export to see your helpers" />
      )}
    </>
  );
}
