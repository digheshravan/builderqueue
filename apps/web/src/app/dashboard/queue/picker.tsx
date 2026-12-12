import {
  awakeAlternatives,
  formatCompact,
  formatDuration,
  formatLocal,
  isInWindow,
  canPlanLane,
  MAX_QUEUE_PER_LANE,
  queueOptions,
  scheduleLane,
  staticData,
  type LootResource,
  type QueueLaneKind,
} from "@builderqueue/core";
import { loadAccountPlan, loadLoot } from "@builderqueue/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { Illustration } from "../station-illustration";
import { upgradeArtwork } from "../upgrade-art";
import { UpgradeLoot } from "../upgrade-loot";
import { buttonVariants } from "@/components/ui/button";
import { PortalState } from "@/components/ui/portal-state";
import { requireUser } from "@/lib/auth";
import { laneLabel, RESOURCE_LABEL } from "@/lib/labels";
import { requestNow } from "@/lib/now";
import { getSleepWindow } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { AddButton } from "./add-button";
import { OptionFilters } from "./option-filters";

// The catalog groups structures under Buildings. These IDs identify their in-game subtypes.
const defenses = new Set([
  1000008, 1000009, 1000011, 1000012, 1000013, 1000019, 1000021, 1000027, 1000028, 1000031, 1000032,
  1000041, 1000043, 1000044, 1000045, 1000048, 1000050, 1000051, 1000052, 1000054, 1000055, 1000056,
  1000057, 1000063, 1000067, 1000072, 1000077, 1000079, 1000081, 1000084, 1000085, 1000086, 1000089,
  1000102, 1000107, 1000108,
]);
const resources = new Set([
  1000002, 1000003, 1000004, 1000005, 1000023, 1000024, 1000035, 1000036, 1000037, 1000038, 1000058,
]);
const army = new Set([
  1000000, 1000006, 1000007, 1000014, 1000020, 1000026, 1000029, 1000040, 1000042, 1000046, 1000049,
  1000059, 1000068, 1000070, 1000071, 1000082, 1000106,
]);

function buildingType(itemId: number) {
  if (defenses.has(itemId)) return "Defenses";
  if (resources.has(itemId)) return "Resources";
  if (army.has(itemId)) return "Army";
  const kind = staticData.lookup(itemId)?.category ?? "other";
  return kind.charAt(0).toUpperCase() + kind.slice(1);
}

export async function QueuePicker({
  searchParams,
  sheet = false,
}: Pick<PageProps<"/dashboard/queue">, "searchParams"> & { sheet?: boolean }) {
  await requireUser();
  const laneId = z.uuid().safeParse((await searchParams).lane);
  if (!laneId.success) notFound();
  const supabase = await createClient();
  const { data: row } = await supabase
    .from("lanes")
    .select("account_id")
    .eq("id", laneId.data)
    .maybeSingle()
    .throwOnError();
  if (!row) notFound();

  const [plan, sleep, now, loot] = await Promise.all([
    loadAccountPlan(supabase, row.account_id),
    getSleepWindow(),
    requestNow(),
    loadLoot(supabase, row.account_id),
  ]);
  const lane = plan?.lanes.find((l) => l.id === laneId.data);
  if (!plan || !lane || !canPlanLane(lane)) notFound();

  const label = laneLabel(lane.kind, lane.slot);
  const onBuilderBase = lane.kind === "bb_builder" || lane.kind === "bb_lab";
  const base = onBuilderBase ? "&base=builder" : "";
  const back = `/dashboard?account=${plan.account.id}${base}`;
  const startAt = scheduleLane(lane, now).endAt;
  const options = plan.parsed
    ? queueOptions(
        plan.parsed,
        staticData,
        lane.kind as QueueLaneKind,
        plan.lanes.flatMap((l) => l.queue),
      )
    : [];
  const full = lane.queue.length >= MAX_QUEUE_PER_LANE;

  return (
    <>
      {!sheet && (
        <Link href={back} className={buttonVariants({ variant: "link", size: "touch" })}>
          ← Village detail
        </Link>
      )}
      <div>
        {sheet ? (
          <h2 className="text-xl font-medium">Queue next · {label}</h2>
        ) : (
          <h1 className="text-3xl font-medium tracking-tight">Queue next · {label}</h1>
        )}
        <p className="text-sm text-muted-foreground">
          {plan.account.nickname} · starts{" "}
          {startAt <= now ? "now" : formatLocal(startAt, sleep.timeZone)}
        </p>
      </div>
      {!plan.parsed && (
        <PortalState title="A fresh export is needed">
          <Link href="/import" className={buttonVariants({ variant: "link", size: "touch" })}>
            Import a village export
          </Link>
        </PortalState>
      )}
      {full && (
        <PortalState title="Queue full">
          <p>This lane already has {MAX_QUEUE_PER_LANE} queued upgrades.</p>
          <Link href={back} className={buttonVariants({ variant: "link", size: "touch" })}>
            Manage queue
          </Link>
        </PortalState>
      )}
      {plan.parsed && !full && options.length === 0 && (
        <PortalState title="No upgrades available">
          This lane has no eligible upgrades at your current levels.
        </PortalState>
      )}
      {!full && options.length > 0 && (
        <OptionFilters
          rows={options.map((o) => {
            const finish = startAt + o.durationSec;
            const asleep = isInWindow(finish, sleep);
            const alternatives = asleep ? awakeAlternatives(options, o, startAt, sleep) : [];
            const title = `${o.name} L${o.fromLevel} → L${o.targetLevel}`;
            const village = onBuilderBase ? "builder" : "home";
            const art = upgradeArtwork(village, o.itemId, o.targetLevel);
            return {
              id: `${o.itemId}:${o.targetLevel}`,
              name: o.name,
              category: buildingType(o.itemId),
              resource: o.resource,
              cost: o.cost,
              durationSec: o.durationSec,
              content: (
                <>
                  <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto]">
                    <div className="row-span-2 rounded-lg border border-border bg-accent/40 sm:row-span-1">
                      <Illustration art={art} variant="comparison" />
                    </div>
                    <div className="min-w-0 break-words text-sm">
                      <p className="font-medium">
                        {title}
                        {o.available > 1 && (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            · {o.available} copies
                          </span>
                        )}
                      </p>
                      <p className="text-zinc-600 dark:text-zinc-400">
                        {formatCompact(o.cost)} {RESOURCE_LABEL[o.resource]} ·{" "}
                        {formatDuration(o.durationSec)}
                      </p>
                      <p className="text-zinc-600 dark:text-zinc-400">
                        Finishes {formatLocal(finish, sleep.timeZone)}
                      </p>
                      {asleep && (
                        <p className="text-muted-foreground">
                          While you sleep.
                          {alternatives.length > 0 &&
                            ` Closest awake: ${alternatives
                              .map(
                                (a) =>
                                  `${a.name} L${a.targetLevel} (${formatDuration(a.durationSec)})`,
                              )
                              .join(", ")}.`}
                        </p>
                      )}
                    </div>
                    <div className="col-start-2 justify-self-start sm:col-start-3 sm:row-start-1">
                      <AddButton
                        accountId={plan.account.id}
                        laneId={lane.id}
                        base={village}
                        itemId={o.itemId}
                        targetLevel={o.targetLevel}
                        label={`Plan upgrade: ${title}`}
                      />
                    </div>
                  </div>
                  <UpgradeLoot
                    accountId={plan.account.id}
                    resource={o.resource}
                    cost={o.cost}
                    balance={loot?.balances[o.resource as LootResource]?.amount ?? null}
                  />
                </>
              ),
            };
          })}
        />
      )}
    </>
  );
}
