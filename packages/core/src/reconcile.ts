import { MAX_HOME_BUILDERS } from "./lanes";
import type { LaneKind } from "./types";

/**
 * Minimal slot matching for re-imports (pulled forward from F7 / Phase 6). A running job that
 * was already on a lane stays on that lane, so its queue stays behind the right job. Detecting
 * that a queued item has started is still Phase 6.
 */
export interface SlotLane {
  kind: LaneKind;
  slot: number;
  itemId: number | null;
  fromLevel: number | null;
  finishAt: number | null;
  preserve?: boolean;
}

type Busy<T> = T & { itemId: number; fromLevel: number; finishAt: number };

const isBusy = <T extends SlotLane>(l: T): l is Busy<T> =>
  l.itemId !== null && l.fromLevel !== null && l.finishAt !== null;

/**
 * Returns `incoming` with job lanes re-slotted to match `previous`. Jobs pair by
 * (kind, item, from level), closest finish first; unmatched jobs fill the lowest free slots.
 * `idle(kind, slot)` makes an empty row. Helper lanes pass through untouched.
 */
export function keepSlots<T extends SlotLane>(
  previous: readonly SlotLane[],
  incoming: readonly T[],
  idle: (kind: LaneKind, slot: number) => T,
): T[] {
  return reconcile(previous, incoming, idle).lanes;
}

export interface ReconcileLane extends SlotLane {
  head?: { id: string; itemId: number; targetLevel: number };
}

export interface ReconcileChange {
  level: number | null;
  kind: LaneKind;
  slot: number;
  itemId: number;
}

export interface ImportDiff {
  completed: ReconcileChange[];
  started: ReconcileChange[];
  boosted: ReconcileChange[];
  newUnplanned: ReconcileChange[];
}

export function reconcile<T extends SlotLane>(
  previous: readonly ReconcileLane[],
  incoming: readonly T[],
  idle: (kind: LaneKind, slot: number) => T,
) {
  const diff: ImportDiff = { completed: [], started: [], boosted: [], newUnplanned: [] };
  const started: string[] = [];
  let ambiguous = false;
  const kinds = [...new Set([...incoming, ...previous].map((l) => l.kind))];
  const lanes = kinds.flatMap((kind) => {
    const rows = incoming.filter((l) => l.kind === kind);
    if (kind === "helper") return rows;

    const old = previous.filter((l) => l.kind === kind);
    const jobs = rows
      .filter((row) => !row.preserve)
      .filter(isBusy)
      .sort((a, b) => a.finishAt - b.finishAt);
    const pairs = old
      .filter(isBusy)
      .flatMap((o) =>
        jobs
          .filter((j) => j.itemId === o.itemId && j.fromLevel === o.fromLevel)
          .map((j) => ({ old: o, slot: o.slot, job: j, gap: Math.abs(o.finishAt - j.finishAt) })),
      )
      .sort((a, b) => a.gap - b.gap || a.slot - b.slot);

    const placed = new Map<number, T>(
      rows.filter((row) => row.preserve).map((row) => [row.slot, row]),
    );
    const matched = new Set<T>();
    for (const { old: prior, slot, job } of pairs) {
      if (placed.has(slot) || matched.has(job)) continue;
      placed.set(slot, { ...job, slot });
      matched.add(job);
      if (job.finishAt < prior.finishAt)
        diff.boosted.push({ kind, slot, itemId: job.itemId, level: job.fromLevel + 1 });
    }
    const open = old.filter((lane) => !placed.has(lane.slot)).sort((a, b) => a.slot - b.slot);
    for (const prior of open) {
      if (prior.itemId !== null && prior.finishAt !== null)
        diff.completed.push({
          kind,
          slot: prior.slot,
          itemId: prior.itemId,
          level: prior.fromLevel === null ? null : prior.fromLevel + 1,
        });
      const head = prior.head;
      if (!head) continue;
      const candidates = jobs.filter(
        (job) =>
          !matched.has(job) && job.itemId === head.itemId && job.fromLevel === head.targetLevel - 1,
      );
      const job = candidates[0];
      if (!job) continue;
      ambiguous ||=
        candidates.length > 1 ||
        open.some(
          (other) =>
            other !== prior &&
            !placed.has(other.slot) &&
            other.head?.itemId === head.itemId &&
            other.head.targetLevel === head.targetLevel,
        );
      placed.set(prior.slot, { ...job, slot: prior.slot });
      matched.add(job);
      started.push(head.id);
      diff.started.push({ kind, slot: prior.slot, itemId: job.itemId, level: job.fromLevel + 1 });
    }

    const slots = [...new Set([...rows, ...old].map((l) => l.slot))].sort((a, b) => a - b);
    let next = (slots.at(-1) ?? 0) + 1;
    const free = slots.filter((s) => !placed.has(s));
    for (const job of jobs) {
      if (matched.has(job)) continue;
      const slot = free.shift() ?? next++;
      placed.set(slot, { ...job, slot });
      diff.newUnplanned.push({ kind, slot, itemId: job.itemId, level: job.fromLevel + 1 });
    }

    if (kind === "builder") {
      // Main builders are at most six. Accounts imported when the event builder counted as a
      // hut can hold a job above six: move it to a free lower slot unless that lane has a queue.
      const lowFree = Array.from({ length: MAX_HOME_BUILDERS }, (_, i) => i + 1).filter(
        (s) => !placed.has(s),
      );
      for (const [slot, job] of [...placed].sort((a, b) => a[0] - b[0])) {
        if (slot <= MAX_HOME_BUILDERS || !isBusy(job)) continue;
        if (old.some((o) => o.slot === slot && o.head)) continue;
        const target = lowFree.shift();
        if (target === undefined) break;
        placed.delete(slot);
        placed.set(target, { ...job, slot: target });
      }
    }

    const wanted = new Set([...rows.map((l) => l.slot), ...placed.keys()]);
    return [...wanted].sort((a, b) => a - b).map((s) => placed.get(s) ?? idle(kind, s));
  });
  return { lanes, diff, started, ambiguous };
}
