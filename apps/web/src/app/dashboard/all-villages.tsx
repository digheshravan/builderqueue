"use client";

import { formatLocal } from "@builderqueue/core/format";
import { ArrowUpRight, Upload } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PortalState } from "@/components/ui/portal-state";
import { laneLabel } from "@/lib/labels";
import { DeleteVillageButton } from "./delete-village-button";
import { LaneRing } from "./lane-ring";
import { laneAvailability, orderVillages, type Village } from "./village-availability";
import { VillageProfile } from "./village-profile";

function useDashboardClock(initialNow: number) {
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    const sync = () => {
      clearInterval(interval);
      if (!document.hidden) {
        tick();
        interval = setInterval(tick, 1000);
      }
    };
    const first = setTimeout(sync, 0);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [initialNow]);
  return now;
}

function Countdown({ remaining }: { remaining: number }) {
  const days = Math.floor(remaining / 86_400);
  const hours = Math.floor((remaining % 86_400) / 3600);
  const minutes = Math.floor((remaining % 3600) / 60);
  const seconds = remaining % 60;
  const units =
    days > 0
      ? ([
          [days, "d", "day"],
          [hours, "h", "hour"],
          [minutes, "m", "minute"],
        ] as const)
      : hours > 0
        ? ([
            [hours, "h", "hour"],
            [minutes, "m", "minute"],
            [seconds, "s", "second"],
          ] as const)
        : ([
            [minutes, "m", "minute"],
            [seconds, "s", "second"],
          ] as const);
  return (
    <span className="inline-flex flex-wrap gap-x-2 gap-y-1">
      <span className="sr-only">
        {units.map(([value, , label]) => `${value} ${label}${value === 1 ? "" : "s"}`).join(", ")}
      </span>
      {units.map(([value, short]) => (
        <span key={short} aria-hidden className="whitespace-nowrap">
          {value}
          <span className="ml-0.5 text-lg font-medium text-muted-foreground sm:text-xl">
            {short}
          </span>
        </span>
      ))}
    </span>
  );
}

export function AllVillages({
  villages,
  initialNow,
  timezone,
}: {
  villages: Village[];
  initialNow: number;
  timezone: string;
}) {
  const now = useDashboardClock(initialNow);
  // Anchor ready ties at load time so completing a countdown never moves a focused card.
  const ordered = useMemo(() => orderVillages(villages, initialNow), [villages, initialNow]);
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">All villages</h1>
          {villages.length > 0 && (
            <p className="mt-1.5 text-sm text-muted-foreground">Sorted by next free home builder</p>
          )}
        </div>
        {villages.length > 0 && (
          <Link className={buttonVariants({ size: "touch" })} href="/import">
            <Upload aria-hidden /> Import village
          </Link>
        )}
      </div>
      {villages.length === 0 ? (
        <PortalState title="No villages yet">
          <Link
            href="/import"
            className="inline-flex min-h-touch items-center font-medium text-primary underline"
          >
            Import your first village
          </Link>
        </PortalState>
      ) : (
        <ul
          aria-label="Villages by next free home builder"
          className="grid items-stretch gap-4 lg:grid-cols-2"
        >
          {ordered.map(({ village, next, builderCount }) => {
            const href = `/dashboard?account=${village.id}`;
            const remaining = next ? Math.max(0, (next.finishAt ?? now) - now) : null;
            const ready = remaining === 0;
            const readyCount = village.lanes.filter(
              (lane) => lane.kind === "builder" && (lane.finishAt === null || lane.finishAt <= now),
            ).length;
            const showProgress = village.lanes.some(
              (lane) => "progress" in laneAvailability(lane, village.exportedAt, now),
            );
            return (
              <li key={village.id} className="min-w-0">
                <article
                  className="flex h-full min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-4 text-card-foreground sm:p-5"
                  aria-labelledby={`village-${village.id}`}
                >
                  <VillageProfile key={village.tag} village={village} timezone={timezone} />
                  <div
                    className={`rounded-xl border p-4 ${ready ? "border-ring/50 bg-accent" : "border-border bg-background"}`}
                  >
                    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm font-medium text-muted-foreground">
                      <span id={`next-builder-${village.id}`}>Next home builder</span>
                      {builderCount > 0 && (
                        <span className="tabular-nums">
                          {readyCount}/{builderCount} free
                        </span>
                      )}
                    </div>
                    <div
                      role="timer"
                      aria-labelledby={`next-builder-${village.id}`}
                      aria-live="off"
                      className={`mt-1.5 text-4xl font-semibold tabular-nums tracking-tight sm:text-5xl ${ready ? "text-primary" : ""}`}
                    >
                      {remaining === null ? (
                        <span className="text-2xl">No builder lanes</span>
                      ) : ready ? (
                        "Free now"
                      ) : (
                        <Countdown remaining={remaining} />
                      )}
                    </div>
                    {next && (
                      <p className="mt-1.5 text-sm text-muted-foreground">
                        {laneLabel(next.kind, next.slot)}
                        {remaining !== null && remaining > 0 && next.finishAt !== null && (
                          <>
                            {" "}
                            ·{" "}
                            <time dateTime={new Date(next.finishAt * 1000).toISOString()}>
                              {formatLocal(next.finishAt, timezone)}
                            </time>
                          </>
                        )}
                      </p>
                    )}
                  </div>
                  {village.lanes.length > 0 ? (
                    <section aria-labelledby={`lanes-${village.id}`}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                        <h3 id={`lanes-${village.id}`} className="text-sm font-semibold">
                          Lanes
                        </h3>
                        {showProgress && (
                          <p className="text-xs text-muted-foreground">
                            Progress since last export
                          </p>
                        )}
                      </div>
                      <ul
                        className="mt-1.5 flex flex-wrap gap-x-0.5 gap-y-1"
                        aria-label="Lane availability"
                      >
                        {/* A helper with no cooldown in the export has nothing to show (OPEN_QUESTIONS #4). */}
                        {village.lanes
                          .filter((lane) => !(lane.kind === "helper" && lane.finishAt === null))
                          .map((lane) => (
                            <LaneRing
                              key={lane.id}
                              lane={lane}
                              now={now}
                              timezone={timezone}
                              exportedAt={village.exportedAt}
                            />
                          ))}
                      </ul>
                    </section>
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Import an export to see this village’s lanes.
                    </p>
                  )}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                    <Link
                      href={href}
                      aria-label={`Open village: ${village.nickname}`}
                      className={buttonVariants({
                        variant: ready ? "default" : "outline",
                        size: "touch",
                        className: "w-full sm:w-auto",
                      })}
                    >
                      Open village <ArrowUpRight aria-hidden />
                    </Link>
                    <DeleteVillageButton accountId={village.id} name={village.nickname} />
                  </div>
                </article>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
