import type { loadVillageAvailability } from "@builderqueue/db";

export type Village = Awaited<ReturnType<typeof loadVillageAvailability>>[number];
export type VillageLane = Village["lanes"][number];

/** Compare only home builders. An empty account has no availability to rank. */
export function orderVillages(villages: Village[], now: number) {
  return villages
    .map((village) => {
      const builders = village.lanes.filter((lane) => lane.kind === "builder");
      const next = builders.reduce<VillageLane | null>((soonest, lane) => {
        if (!soonest) return lane;
        const freeAt = Math.max(lane.finishAt ?? now, now);
        const soonestAt = Math.max(soonest.finishAt ?? now, now);
        return freeAt < soonestAt ? lane : soonest;
      }, null);
      return { village, next, builderCount: builders.length };
    })
    .sort((a, b) => {
      const aFree = a.next ? Math.max(a.next.finishAt ?? now, now) : Infinity;
      const bFree = b.next ? Math.max(b.next.finishAt ?? now, now) : Infinity;
      return (
        aFree - bFree ||
        a.village.nickname.localeCompare(b.village.nickname, "en") ||
        a.village.id.localeCompare(b.village.id, "en")
      );
    });
}

export function laneAvailability(lane: VillageLane, exportedAt: number | null, now: number) {
  if (lane.finishAt === null && lane.kind === "helper") return { status: "unknown" } as const;
  if (lane.finishAt === null || lane.finishAt <= now) return { status: "ready" } as const;
  if (exportedAt === null || exportedAt >= lane.finishAt) return { status: "timed" } as const;
  const progress = Math.max(
    0,
    Math.floor((100 * (now - exportedAt)) / (lane.finishAt - exportedAt)),
  );
  return { status: "timed", progress } as const;
}
