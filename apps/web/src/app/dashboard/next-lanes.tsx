import { formatLocal, scheduleLane, type LaneKind } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { ArrowDownRight, FlaskConical, Hammer, PawPrint, Pickaxe } from "lucide-react";
import Link from "next/link";
import { TimeLeft } from "@/components/time-left";
import { laneLabel } from "@/lib/labels";

const groups = [
  { kind: "builder", title: "Home builders", Icon: Hammer },
  { kind: "lab", title: "Laboratory", Icon: FlaskConical },
  { kind: "pet", title: "Pet House", Icon: PawPrint },
  { kind: "bb_builder", title: "Builder Base", Icon: Pickaxe },
  { kind: "bb_lab", title: "Star Laboratory", Icon: FlaskConical },
] satisfies { kind: LaneKind; title: string; Icon: typeof Hammer }[];

export function NextLanes({
  lanes,
  now,
  timezone,
}: {
  lanes: readonly StoredPlanLane[];
  now: number;
  timezone: string;
}) {
  return (
    <section className="space-y-3" aria-labelledby="availability-title">
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <h2 id="availability-title" className="text-lg font-semibold tracking-tight">
          Next available lanes
        </h2>
        <Link
          href="/dashboard?account=all"
          className="inline-flex min-h-11 items-center text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          All villages
        </Link>
      </div>
      {lanes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-zinc-300 px-4 py-3 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          Import a village export to see when your lanes free up.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {groups.map(({ kind, title, Icon }) => {
            const group = lanes
              .filter((lane) => lane.kind === kind)
              .map((lane) => ({ lane, ...scheduleLane(lane, now) }))
              .sort((a, b) => a.freeAt - b.freeAt || a.lane.slot - b.lane.slot);
            const next = group[0];
            if (!next) return null;
            const ready = group.filter((lane) => lane.idle).length;
            return (
              <li key={kind} className="min-w-0">
                <a
                  href={`#lane-${next.lane.id}`}
                  className="group grid h-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl border border-border bg-card p-3 transition-colors hover:border-ring focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="grid size-9 place-items-center rounded-lg bg-muted text-muted-foreground">
                    <Icon aria-hidden className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{title}</span>
                    <span className="block text-sm font-medium tabular-nums text-foreground">
                      <TimeLeft at={next.freeAt} now={now} done="Free now" />
                    </span>
                    <span className="block text-xs leading-5 text-muted-foreground">
                      {ready}/{group.length} free
                      {next.lane.kind === "builder" || next.lane.kind === "bb_builder"
                        ? ` · ${laneLabel(next.lane.kind, next.lane.slot)}`
                        : ""}
                    </span>
                    {next.freeAt > now && (
                      <span className="block text-xs leading-5 text-muted-foreground">
                        {formatLocal(next.freeAt, timezone)}
                      </span>
                    )}
                  </span>
                  <ArrowDownRight
                    aria-hidden
                    className="size-4 text-muted-foreground group-hover:text-primary"
                  />
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
