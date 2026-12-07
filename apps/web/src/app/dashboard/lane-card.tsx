import type { LootEstimate } from "@builderqueue/core";
import {
  formatCompact,
  formatDuration,
  formatLocal,
  isInWindow,
  MAX_QUEUE_PER_LANE,
  scheduleLane,
  staticData,
  type DailyWindow,
} from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import Link from "next/link";
import { TimeLeft } from "@/components/time-left";
import { laneLabel, RESOURCE_LABEL } from "@/lib/labels";
import { QueueList, type QueueRow } from "./queue-list";
import { Timeline, type Bar } from "./timeline";

interface Props {
  lane: StoredPlanLane;
  estimates: ReadonlyMap<string,LootEstimate>;
  stale: Set<string>;
  sleep: DailyWindow;
  now: number;
}

export function LaneCard({ lane, stale, estimates, sleep, now }: Props) {
  const { idle, freeAt, segments } = scheduleLane(lane, now);
  const label = laneLabel(lane.kind, lane.slot);
  const current = !idle && lane.currentItemId !== null ? lane.currentItemId : null;
  const currentName = current === null ? null : staticData.nameOf(current).name;
  const from = lane.currentFromLevel ?? 0;

  const rows: QueueRow[] = segments.map(({ item, endAt }) => ({
    id: item.id,
    title: `${staticData.nameOf(item.itemId).name} → L${item.targetLevel}`,
    detail: `${formatCompact(item.cost)} ${RESOURCE_LABEL[item.resource]} · ${formatDuration(item.durationSec)}`,
    finish: formatLocal(endAt, sleep.timeZone),
    asleep: isInWindow(endAt, sleep),
    estimate: estimates.get(item.id),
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
      className={`flex flex-col gap-2 rounded-lg border p-3 ${
        idle
          ? "border-amber-400 bg-amber-50 dark:border-amber-700 dark:bg-amber-950/30"
          : "border-zinc-200 dark:border-zinc-800"
      }`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-semibold">{label}</h2>
        {idle ? (
          <p className="text-sm font-medium text-amber-700 dark:text-amber-400">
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
      {rows.length > 0 && <QueueList laneId={lane.id} rows={rows} />}
      {rows.length < MAX_QUEUE_PER_LANE && (
        <Link
          href={`/dashboard/queue?lane=${lane.id}`}
          className="self-start rounded-md border border-zinc-300 px-3 py-1.5 text-sm dark:border-zinc-700"
        >
          Queue next
        </Link>
      )}
    </li>
  );
}
