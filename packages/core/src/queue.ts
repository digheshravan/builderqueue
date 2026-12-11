import { laneKindForSection } from "./parse";
import { isInWindow, type DailyWindow } from "./sleep";
import type { StaticData } from "./staticData";
import type { Resource } from "./static/types";
import type { LaneKind, ParsedExport } from "./types";

export const MAX_QUEUE_PER_LANE = 3;

export type QueueLaneKind = Exclude<LaneKind, "helper" | "goblin">;

/** One upgrade the picker can offer. Copies of the same item at the same level are one option. */
export interface QueueOption {
  itemId: number;
  name: string;
  fromLevel: number;
  targetLevel: number;
  cost: number;
  resource: Resource;
  durationSec: number;
  /** Copies in the export that could take this upgrade. */
  copies: number;
  /** Copies not queued anywhere yet. */
  available: number;
}

export interface QueuedRef {
  itemId: number;
  targetLevel: number;
}

const keyOf = (itemId: number, targetLevel: number) => `${itemId}:${targetLevel}`;

/**
 * Every upgrade this account could queue on a lane of `kind`, shortest first. `queued` is
 * everything queued on the whole account, so an item can't sit in two lanes at once.
 * Options with no copy left are included with `available: 0`.
 */
export function allQueueOptions(
  parsed: ParsedExport,
  data: StaticData,
  kind: QueueLaneKind,
  queued: readonly QueuedRef[],
): QueueOption[] {
  const byKey = new Map<string, QueueOption>();
  for (const { instance, item, next } of data.upgradeable(parsed)) {
    if (laneKindForSection(instance.section) !== kind) continue;
    const key = keyOf(item.id, next.level);
    const existing = byKey.get(key);
    if (existing) {
      existing.copies += 1;
      existing.available += 1;
      continue;
    }
    byKey.set(key, {
      itemId: item.id,
      name: item.name,
      fromLevel: next.level - 1,
      targetLevel: next.level,
      cost: next.cost,
      resource: next.resource,
      durationSec: next.durationSec,
      copies: 1,
      available: 1,
    });
  }
  for (const q of queued) {
    const option = byKey.get(keyOf(q.itemId, q.targetLevel));
    if (option) option.available = Math.max(0, option.available - 1);
  }
  return [...byKey.values()].sort(
    (a, b) => a.durationSec - b.durationSec || a.name.localeCompare(b.name),
  );
}

/** The picker list: only upgrades that still have a free copy. */
export function queueOptions(
  parsed: ParsedExport,
  data: StaticData,
  kind: QueueLaneKind,
  queued: readonly QueuedRef[],
): QueueOption[] {
  return allQueueOptions(parsed, data, kind, queued).filter((o) => o.available > 0);
}

/**
 * IDs of queued items that the latest export can no longer satisfy (already started, done, or
 * fewer copies than queued). Earlier entries in `queued` get the copies first.
 */
export function staleQueueIds(
  parsed: ParsedExport,
  queued: readonly (QueuedRef & { id: string })[],
): Set<string> {
  const free = new Map<string, number>();
  for (const i of parsed.instances) {
    if (i.running || i.level === null) continue;
    const key = keyOf(i.itemId, i.level + 1);
    free.set(key, (free.get(key) ?? 0) + 1);
  }
  const stale = new Set<string>();
  for (const q of queued) {
    const key = keyOf(q.itemId, q.targetLevel);
    const left = free.get(key) ?? 0;
    if (left > 0) free.set(key, left - 1);
    else stale.add(q.id);
  }
  return stale;
}

/**
 * Options that, started at `startAt`, finish outside the sleep window, closest in duration to
 * `chosen` first.
 */
export function awakeAlternatives(
  options: readonly QueueOption[],
  chosen: QueueOption,
  startAt: number,
  sleep: DailyWindow,
  limit = 2,
): QueueOption[] {
  const gap = (o: QueueOption) => Math.abs(o.durationSec - chosen.durationSec);
  return options
    .filter((o) => o !== chosen && !isInWindow(startAt + o.durationSec, sleep))
    .sort((a, b) => gap(a) - gap(b))
    .slice(0, limit);
}
