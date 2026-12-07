import {
  awakeAlternatives,
  formatCompact,
  formatDuration,
  formatLocal,
  isInWindow,
  MAX_QUEUE_PER_LANE,
  queueOptions,
  scheduleLane,
  staticData,
  type QueueLaneKind,
} from "@builderqueue/core";
import { loadAccountPlan } from "@builderqueue/db";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { laneLabel, RESOURCE_LABEL } from "@/lib/labels";
import { requestNow } from "@/lib/now";
import { getSleepWindow } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { AddButton } from "./add-button";

export default function QueuePage({ searchParams }: PageProps<"/dashboard/queue">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading upgrades…</p>}>
        <Picker searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Picker({ searchParams }: Pick<PageProps<"/dashboard/queue">, "searchParams">) {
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

  const [plan, sleep, now] = await Promise.all([
    loadAccountPlan(supabase, row.account_id),
    getSleepWindow(),
    requestNow(),
  ]);
  const lane = plan?.lanes.find((l) => l.id === laneId.data);
  if (!plan || !lane) notFound();

  const label = laneLabel(lane.kind, lane.slot);
  const back = `/dashboard?account=${plan.account.id}`;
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
      <Link href={back} className="text-sm underline">
        ← Dashboard
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">Queue next: {label}</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          {plan.account.nickname} · starts{" "}
          {startAt <= now ? "now" : formatLocal(startAt, sleep.timeZone)}
        </p>
      </div>
      {!plan.parsed && (
        <p className="text-sm">
          <Link href="/import" className="underline">
            Import a fresh export
          </Link>{" "}
          to see available upgrades.
        </p>
      )}
      {full && (
        <p className="text-sm">
          This lane already has {MAX_QUEUE_PER_LANE} queued.{" "}
          <Link href={back} className="underline">
            Manage its queue
          </Link>
          .
        </p>
      )}
      {plan.parsed && !full && options.length === 0 && (
        <p className="text-sm">
          Nothing left to queue here at your current Town Hall and building levels.
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {!full &&
          options.map((o) => {
            const finish = startAt + o.durationSec;
            const asleep = isInWindow(finish, sleep);
            const alternatives = asleep ? awakeAlternatives(options, o, startAt, sleep) : [];
            const title = `${o.name} L${o.fromLevel} → L${o.targetLevel}`;
            return (
              <li
                key={`${o.itemId}:${o.targetLevel}`}
                className="flex items-start gap-3 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800"
              >
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">
                    {title}
                    {o.available > 1 && (
                      <span className="font-normal text-zinc-500"> · {o.available} copies</span>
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
                    <p className="text-indigo-600 dark:text-indigo-400">
                      While you sleep.
                      {alternatives.length > 0 &&
                        ` Closest awake: ${alternatives
                          .map(
                            (a) => `${a.name} L${a.targetLevel} (${formatDuration(a.durationSec)})`,
                          )
                          .join(", ")}.`}
                    </p>
                  )}
                </div>
                <AddButton
                  accountId={plan.account.id}
                  laneId={lane.id}
                  itemId={o.itemId}
                  targetLevel={o.targetLevel}
                  label={`Add ${title}`}
                />
              </li>
            );
          })}
      </ul>
    </>
  );
}
