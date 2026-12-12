import type { LootResource, LootSnapshot, Village } from "@builderqueue/core";
import {
  formatLocal,
  isInWindow,
  canPlanLane,
  MAX_QUEUE_PER_LANE,
  staticData,
  type DailyWindow,
} from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import Link from "next/link";
import { SelectTimelineLane } from "@/components/island/selection";
import { TimeLeft } from "@/components/time-left";
import { laneLabel } from "@/lib/labels";
import { QueueList, type QueueRow } from "./queue-list";
import { Illustration } from "./station-illustration";
import { currentTone } from "./timeline";
import { upgradeArtwork } from "./upgrade-art";

interface Props {
  lane: StoredPlanLane;
  loot: LootSnapshot | null;
  accountId: string;
  openQueueId?: string;
  stale: Set<string>;
  sleep: DailyWindow;
  now: number;
  village: Village;
}

export function LaneCard({
  lane,
  stale,
  loot,
  accountId,
  openQueueId,
  sleep,
  now,
  village,
}: Props) {
  const label = laneLabel(lane.kind, lane.slot);
  const activeFinish = lane.finishAt !== null && lane.finishAt > now ? lane.finishAt : null;
  const currentId = activeFinish !== null ? lane.currentItemId : null;
  const currentName = currentId === null ? "Active upgrade" : staticData.nameOf(currentId).name;
  const from = lane.currentFromLevel;

  const rows: QueueRow[] = lane.queue.map((item) => ({
    id: item.id,
    title: `${staticData.nameOf(item.itemId).name} · L${item.targetLevel - 1} → L${item.targetLevel}`,
    art: upgradeArtwork(village, item.itemId, item.targetLevel),
    resource: item.resource,
    balance: loot?.balances[item.resource as LootResource]?.amount ?? null,
    openLoot: item.id === openQueueId,
    stale: stale.has(item.id),
    cost: item.cost,
    durationSec: item.durationSec,
  }));

  return (
    <li
      id={`lane-${lane.id}`}
      tabIndex={-1}
      className="min-w-0 scroll-mt-4 space-y-3 rounded-xl border border-border bg-card p-3 target:border-ring target:ring-1 target:ring-ring has-[[aria-pressed=true]]:border-ring sm:p-4"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border pb-2">
        <SelectTimelineLane id={lane.id} label={label} />
        {activeFinish === null && <p className="text-sm font-medium text-primary">Ready now</p>}
      </div>
      {activeFinish !== null && (
        <div className="flex items-center gap-3 rounded-lg bg-background px-2 py-2">
          <Illustration
            art={
              currentId !== null && from !== null
                ? upgradeArtwork(village, currentId, from + 1)
                : null
            }
            variant="comparison"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <span aria-hidden className={`size-2 rounded-full ${currentTone.bar}`} />
              Ongoing
            </span>
            <p className="break-words text-sm font-medium">
              {currentName}
              {from !== null && (
                <span className="font-normal text-muted-foreground">
                  {" "}
                  · L{from} → L{from + 1}
                </span>
              )}
            </p>
            <p className="text-xs text-muted-foreground">
              Finishes {formatLocal(activeFinish, sleep.timeZone)}
              {isInWindow(activeFinish, sleep) && (
                <span className="font-medium text-indigo-700 dark:text-indigo-300">
                  {" "}
                  · While you sleep
                </span>
              )}
            </p>
            <p className="text-xs font-medium tabular-nums">
              Remaining · <TimeLeft at={activeFinish} now={now} done="Ready" />
            </p>
          </div>
        </div>
      )}
      <QueueList
        accountId={accountId}
        lane={{ id: lane.id, kind: lane.kind, slot: lane.slot }}
        rows={rows}
        now={now}
        timezone={sleep.timeZone}
        ongoing={activeFinish === null ? null : { title: currentName, endAt: activeFinish }}
      />
      {canPlanLane(lane) && rows.length < MAX_QUEUE_PER_LANE && (
        <Link
          href={`/dashboard/queue?lane=${lane.id}`}
          prefetch={false}
          scroll={false}
          className="inline-flex min-h-touch items-center rounded-lg border border-border px-3 text-sm font-medium hover:border-ring focus-visible:outline-2 focus-visible:outline-ring"
        >
          Queue next
        </Link>
      )}
    </li>
  );
}
