import {
  dashboardStats,
  laneJobKey,
  equipmentPlan,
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
import { getProfile, getTimezone } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { AllVillages } from "./all-villages";
import { HelpersStrip } from "./helpers-strip";
import { LaneCard } from "./lane-card";
import { groupDashboardQueue } from "./queue-groups";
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

  const [plan, profile, now, loot] = await Promise.all([
    loadAccountPlan(supabase, selected.id),
    getProfile(),
    requestNow(),
    loadLoot(supabase, selected.id),
  ]);
  if (!plan) return <VillageUnavailable />;
  const sleep = { start: profile.sleep_start, end: profile.sleep_end, timeZone: profile.timezone };
  const laneReminders = Object.fromEntries(
    plan.lanes.map((lane) => {
      const jobKey = laneJobKey(lane);
      return [lane.id, { jobKey, on: !jobKey || lane.mutedJob !== jobKey }];
    }),
  );

  const village = base === "builder" ? "builder" : "home";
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
  const groups = groupDashboardQueue(village, lanes, plan.parsed);
  const queueLanes = [...groups.builders, ...groups.specialists];
  const builders = groups.builders.map((lane) => ({ lane, ...scheduleLane(lane, now) }));
  const nextFreeAt = builders.length ? Math.min(...builders.map(({ freeAt }) => freeAt)) : null;
  const nextPlannerLane = builders
    .filter(({ lane }) => lane.queue.length < MAX_QUEUE_PER_LANE)
    .sort((a, b) => a.endAt - b.endAt || a.lane.slot - b.lane.slot)[0]?.lane;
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
  const queuedLane = queueLanes.find((lane) => lane.queue.some((item) => item.id === queued));
  const queueAndHelpers = (
    <>
      {village === "home" && (
        <HelpersStrip parsed={plan.parsed} lanes={queueLanes} now={now} timezone={sleep.timeZone} />
      )}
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
        {queueLanes.length === 0 ? (
          <PortalState title="No upgrade lanes yet">
            <Link href="/import" className={buttonVariants({ variant: "link", size: "touch" })}>
              Import a village export
            </Link>
          </PortalState>
        ) : (
          [
            { title: "Builders", lanes: groups.builders },
            { title: "Specialist buildings", lanes: groups.specialists },
          ].map(
            ({ title, lanes: group }) =>
              group.length > 0 && (
                <section key={title} className="space-y-2">
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <ul className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
                    {group.map((lane) => (
                      <LaneCard
                        key={lane.id}
                        lane={lane}
                        stale={stale}
                        loot={loot}
                        accountId={selected.id}
                        openQueueId={typeof queued === "string" ? queued : undefined}
                        sleep={sleep}
                        now={now}
                        village={village}
                      />
                    ))}
                  </ul>
                </section>
              ),
          )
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
        stats={dashboardStats(queueLanes, now)}
      />

      <VillageStations
        key={`${selected.id}:${village}:${queuedLane?.id ?? ""}`}
        initialLaneId={queuedLane?.id}
        stations={stations}
        now={now}
        timeZone={sleep.timeZone}
        accountId={selected.id}
        blacksmith={blacksmith}
        reminders={laneReminders}
        telegramLinked={profile.telegram_chat_id !== null}
        remindersPaused={profile.quiet}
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
