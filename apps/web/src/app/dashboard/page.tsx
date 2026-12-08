import {
  dashboardStats,
  equipmentPlan,
  formatLocal,
  MAX_QUEUE_PER_LANE,
  scheduleLane,
  staleQueueIds,
  visibleLanes,
} from "@builderqueue/core";
import {
  loadVillageAvailability,
  loadAccountPlan,
  loadLoot,
  loadBlacksmithPlan,
} from "@builderqueue/db";
import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { z } from "zod";
import { buttonVariants } from "@/components/ui/button";
import { PortalSkeleton, PortalState } from "@/components/ui/portal-state";
import { requireUser } from "@/lib/auth";
import { requestNow } from "@/lib/now";
import { getSleepWindow, getTimezone } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { AllVillages } from "./all-villages";
import { HelpersStrip } from "./helpers-strip";
import { LaneCard } from "./lane-card";
import { LootForm } from "./loot-form";
import { NextLanes } from "./next-lanes";
import { villageStations } from "./station-model";
import { VillageHeader } from "./village-header";
import { VillageStations } from "./village-stations";
import { heroArtworkByName, upgradeArtwork } from "./upgrade-art";

export const metadata = { title: "Villages · BuilderQueue" };

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl min-h-[75vh] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
      <Suspense fallback={<PortalSkeleton page label="Loading villages" />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const user = await requireUser();
  const { account: wanted, base, queued } = await searchParams;
  const supabase = await createClient();
  if (!wanted || wanted === "all") {
    const [now, timezone] = await Promise.all([requestNow(), getTimezone()]);
    const villages = await loadVillageAvailability(supabase, user.id, now);
    return <AllVillages villages={villages} initialNow={now} timezone={timezone} />;
  }

  if (!z.uuid().safeParse(wanted).success || typeof wanted !== "string") {
    return <VillageUnavailable />;
  }

  const { data: selected, error } = await supabase
    .from("accounts")
    .select("id, nickname, last_export_at, coc_verified_at, th_level")
    .eq("id", wanted)
    .maybeSingle();
  if (error) throw new Error("Could not load accounts.", { cause: error });
  if (!selected) return <VillageUnavailable />;

  const [plan, sleep, now, loot] = await Promise.all([
    loadAccountPlan(supabase, selected.id),
    getSleepWindow(),
    requestNow(),
    loadLoot(supabase, selected.id),
  ]);
  if (!plan) return <VillageUnavailable />;

  const village = base === "builder" ? "builder" : "home";
  const builderKind = village === "builder" ? "bb_builder" : "builder";
  const hallLevel =
    village === "builder"
      ? (plan.parsed?.bhLevel ?? null)
      : (plan.parsed?.thLevel ?? selected.th_level);
  const exportedAt = selected.last_export_at ? Date.parse(selected.last_export_at) / 1000 : null;
  const lanes = visibleLanes(plan.lanes, plan.account.builderCount, now).filter((lane) =>
    village === "builder"
      ? lane.kind === "bb_builder" &&
        (hallLevel !== null || lane.finishAt !== null || lane.queue.length > 0)
      : lane.kind !== "bb_builder",
  );
  const builders = lanes
    .filter((lane) => lane.kind === builderKind)
    .map((lane) => ({ lane, ...scheduleLane(lane, now) }));
  const nextFreeAt = builders.length ? Math.min(...builders.map(({ freeAt }) => freeAt)) : null;
  const nextPlannerLane = builders
    .filter(({ lane }) => lane.queue.length < MAX_QUEUE_PER_LANE)
    .sort((a, b) => a.endAt - b.endAt || a.lane.slot - b.lane.slot)[0]?.lane;
  const values = Object.fromEntries(
    Object.entries(loot?.balances ?? {}).flatMap(([resource, b]) => {
      const key = resource === "dark_elixir" ? "dark" : resource;
      return [
        [key, b.amount],
        [key + "_rate", b.rate],
        ["storage_" + key, b.capacity],
      ];
    }),
  );
  const stale = plan.parsed
    ? staleQueueIds(
        plan.parsed,
        plan.lanes.flatMap((l) => l.queue),
      )
    : new Set<string>();

  const stations = villageStations({ village, parsed: plan.parsed, lanes, loot, stale, now });
  const savedEquipment = stations.some(({ id }) => id === "building-1000070")
    ? await loadBlacksmithPlan(supabase, selected.id)
    : null;
  const equipment = savedEquipment ? equipmentPlan(plan.parsed, savedEquipment.priorities) : null;
  const blacksmith =
    equipment && savedEquipment
      ? {
          ...equipment,
          revision: savedEquipment.revision,
          balances: savedEquipment.balances,
          heroArt: Object.fromEntries(
            [...new Set(equipment.options.map(({ hero }) => hero))].map((hero) => [
              hero,
              heroArtworkByName(hero),
            ]),
          ),
          art: Object.fromEntries(
            equipment.options.map(({ id, current }) => [id, upgradeArtwork("home", id, current)]),
          ),
        }
      : undefined;
  const queuedLane = lanes.find((lane) => lane.queue.some((item) => item.id === queued));
  const queueAndHelpers = (
    <>
      {village === "home" && (
        <HelpersStrip helpers={plan.parsed?.helpers ?? []} now={now} timezone={sleep.timeZone} />
      )}
      <NextLanes lanes={lanes} now={now} timezone={sleep.timeZone} />
      <section
        id="upgrade-queue"
        aria-labelledby="upgrade-queue-title"
        className="scroll-mt-4 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 id="upgrade-queue-title" className="text-2xl font-semibold tracking-tight">
              Upgrade queue
            </h2>
            <p className="text-sm text-muted-foreground">Next 14 days · center mark at day 7</p>
          </div>
          {nextPlannerLane && (
            <Link
              href={`/dashboard/queue?lane=${nextPlannerLane.id}`}
              prefetch={false}
              scroll={false}
              className={buttonVariants({ size: "touch" })}
            >
              <Plus aria-hidden /> Plan upgrade
            </Link>
          )}
        </div>
        {village === "home" && (
          <LootForm
            accountId={selected.id}
            values={values}
            updated={loot ? formatLocal(loot.updatedAt, sleep.timeZone) : null}
          />
        )}
        {lanes.length === 0 ? (
          <PortalState title="No upgrade lanes yet">
            <Link href="/import" className={buttonVariants({ variant: "link", size: "touch" })}>
              Import a village export
            </Link>
          </PortalState>
        ) : (
          <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {lanes.map((lane) => (
              <LaneCard
                key={lane.id}
                lane={lane}
                stale={stale}
                loot={loot}
                accountId={selected.id}
                openQueueId={typeof queued === "string" ? queued : undefined}
                sleep={sleep}
                now={now}
              />
            ))}
          </ul>
        )}
      </section>
    </>
  );

  return (
    <>
      <VillageHeader
        id={selected.id}
        nickname={selected.nickname}
        tag={plan.account.tag}
        verified={Boolean(selected.coc_verified_at)}
        exportedAt={exportedAt}
        timezone={sleep.timeZone}
        village={village}
        level={hallLevel}
        nextFreeAt={nextFreeAt}
        now={now}
        stats={dashboardStats(lanes, now)}
      />

      <VillageStations
        key={`${selected.id}:${village}:${queuedLane?.id ?? ""}`}
        initialLaneId={queuedLane?.id}
        stations={stations}
        now={now}
        timeZone={sleep.timeZone}
        accountId={selected.id}
        blacksmith={blacksmith}
      >
        {queueAndHelpers}
      </VillageStations>
    </>
  );
}

function VillageUnavailable() {
  return (
    <PortalState title="Village unavailable" heading="h1">
      <Link href="/dashboard" className={buttonVariants({ variant: "link", size: "touch" })}>
        See all villages
      </Link>
    </PortalState>
  );
}
