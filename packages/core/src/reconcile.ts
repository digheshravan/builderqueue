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
  const kinds = [...new Set(incoming.map((l) => l.kind))];
  return kinds.flatMap((kind) => {
    const rows = incoming.filter((l) => l.kind === kind);
    if (kind === "helper") return rows;

    const old = previous.filter((l) => l.kind === kind);
    const jobs = rows.filter(isBusy).sort((a, b) => a.finishAt - b.finishAt);
    const pairs = old
      .filter(isBusy)
      .flatMap((o) =>
        jobs
          .filter((j) => j.itemId === o.itemId && j.fromLevel === o.fromLevel)
          .map((j) => ({ slot: o.slot, job: j, gap: Math.abs(o.finishAt - j.finishAt) })),
      )
      .sort((a, b) => a.gap - b.gap || a.slot - b.slot);

    const placed = new Map<number, T>();
    const matched = new Set<T>();
    for (const { slot, job } of pairs) {
      if (placed.has(slot) || matched.has(job)) continue;
      placed.set(slot, { ...job, slot });
      matched.add(job);
    }

    const slots = [...new Set([...rows, ...old].map((l) => l.slot))].sort((a, b) => a - b);
    let next = (slots.at(-1) ?? 0) + 1;
    const free = slots.filter((s) => !placed.has(s));
    for (const job of jobs) {
      if (matched.has(job)) continue;
      const slot = free.shift() ?? next++;
      placed.set(slot, { ...job, slot });
    }

    const wanted = new Set([...rows.map((l) => l.slot), ...placed.keys()]);
    return [...wanted].sort((a, b) => a - b).map((s) => placed.get(s) ?? idle(kind, s));
  });
}
