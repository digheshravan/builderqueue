import type { LootResource, LootSnapshot } from "@builderqueue/core";
import {
  formatLocal,
  isInWindow,
  MAX_QUEUE_PER_LANE,
  scheduleLane,
  staticData,
  type DailyWindow,
} from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import Link from "next/link";
import { SelectTimelineLane } from "@/components/island/selection";
import { TimeLeft } from "@/components/time-left";
import { laneLabel } from "@/lib/labels";
import { QueueList, type QueueRow } from "./queue-list";
import { Timeline, type Bar } from "./timeline";

interface Props {
  lane: StoredPlanLane;
  loot: LootSnapshot | null;
  accountId: string;
  openQueueId?: string;
  stale: Set<string>;
  sleep: DailyWindow;
  now: number;
}

export function LaneCard({ lane, stale, loot, accountId, openQueueId, sleep, now }: Props) {
  const { idle, freeAt, segments } = scheduleLane(lane, now);
  const label = laneLabel(lane.kind, lane.slot);
  const current = !idle && lane.currentItemId !== null ? lane.currentItemId : null;
  const currentName = current === null ? null : staticData.nameOf(current).name;
  const from = lane.currentFromLevel ?? 0;

  const rows: QueueRow[] = segments.map(({ item, endAt }) => ({
    id: item.id,
    title: `${staticData.nameOf(item.itemId).name} → L${item.targetLevel}`,
    finish: formatLocal(endAt, sleep.timeZone),
    asleep: isInWindow(endAt, sleep),
    resource: item.resource,
    balance: loot?.balances[item.resource as LootResource]?.amount ?? null,
    openLoot: item.id === openQueueId,
    stale: stale.has(item.id),
    cost: item.cost,
    durationSec: item.durationSec,
  }));

  const bars: Bar[] = [
    ...(idle
      ? []
      : [{ startAt: now, endAt: freeAt, label: currentName ?? label, tone: "current" as const }]),
    ...segments.map((s, i) => ({
      startAt: s.startAt,
      endAt: s.endAt,
      label: rows[i]!.title,
      tone: "queued" as const,
    })),
  ];

  return (
    <li
      id={`lane-${lane.id}`}
      tabIndex={-1}
      className={`flex min-w-0 scroll-mt-4 flex-col gap-3 rounded-xl border p-3 target:border-ring target:ring-1 target:ring-ring has-[[aria-pressed=true]]:border-ring has-[[aria-pressed=true]]:ring-1 has-[[aria-pressed=true]]:ring-ring sm:p-4 ${
        idle ? "border-ring/40 bg-accent" : "border-border bg-card"
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <SelectTimelineLane id={lane.id} label={label} />
        {idle ? (
          <p className="text-sm font-medium text-primary">
            {lane.kind === "builder" || lane.kind === "bb_builder" ? "Builder" : label} free now
          </p>
        ) : (
          <p className="text-sm tabular-nums">
            <TimeLeft at={freeAt} now={now} done="done" />
          </p>
        )}
      </div>
      {current !== null && (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          <span className="font-medium text-zinc-900 dark:text-zinc-100">{currentName}</span> L
          {from} → L{from + 1} · {formatLocal(freeAt, sleep.timeZone)}
          {isInWindow(freeAt, sleep) && (
            <span className="text-indigo-600 dark:text-indigo-400"> · while you sleep</span>
          )}
        </p>
      )}
      <Timeline bars={bars} now={now} />
      {rows.length > 0 && <QueueList accountId={accountId} laneId={lane.id} rows={rows} />}
      {rows.length < MAX_QUEUE_PER_LANE && (
        <Link
          href={`/dashboard/queue?lane=${lane.id}`}
          prefetch={false}
          scroll={false}
          className="inline-flex min-h-11 items-center self-start rounded-lg border border-zinc-300 px-3 text-sm font-medium hover:border-ring focus-visible:outline-2 focus-visible:outline-ring dark:border-zinc-700"
        >
          Queue next
        </Link>
      )}
    </li>
  );
}
