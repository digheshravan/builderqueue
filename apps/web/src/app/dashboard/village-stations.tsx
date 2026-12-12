"use client";

import { formatDuration, formatLocal } from "@builderqueue/core/format";
import { ArrowRight, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { IslandSelection } from "@/components/island/selection";
import { TimeLeft } from "@/components/time-left";
import { buttonVariants } from "@/components/ui/button";
import { BlacksmithPanel, type BlacksmithView } from "./blacksmith-panel";
import { ReminderToggle, type LaneReminderState } from "./reminder-toggle";
import { Illustration } from "./station-illustration";
import type { Station } from "./station-model";
import type { UpgradeArt } from "./upgrade-art";
import { UpgradeLoot } from "./upgrade-loot";

const panel = "min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5";

export function VillageStations({
  stations: initialStations,
  initialLaneId,
  now,
  timeZone,
  accountId,
  blacksmith,
  reminders = {},
  telegramLinked = false,
  remindersPaused = false,
  children,
}: {
  stations: Station[];
  initialLaneId?: string;
  now: number;
  timeZone: string;
  accountId: string;
  blacksmith?: BlacksmithView;
  reminders?: Record<string, LaneReminderState>;
  telegramLinked?: boolean;
  remindersPaused?: boolean;
  children: ReactNode;
}) {
  const [picked, select] = useState(initialLaneId ?? null);
  const eventEnd = initialStations.find((station) => !station.planning)?.current?.finishAt;
  const [expiredAt, setExpiredAt] = useState<number | null>(null);
  useEffect(() => {
    if (!eventEnd) return;
    const timer = setTimeout(
      () => setExpiredAt(eventEnd),
      Math.max(0, eventEnd * 1000 - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [eventEnd]);
  const stations =
    eventEnd && expiredAt === eventEnd
      ? initialStations.filter((station) => station.planning)
      : initialStations;
  const selected = stations.find((station) => station.id === picked) ?? stations[0];
  if (!selected) return children;

  const groups = [
    { id: "builders", title: "Builders" },
    { id: "specialists", title: "Specialist buildings" },
  ] as const;
  const { current, next } = selected;
  const equipment = selected.id === "building-1000070" ? blacksmith : undefined;

  return (
    <IslandSelection.Provider
      value={{
        selected: selected.id,
        select,
        isSelectable: (id) => stations.some((station) => station.laneId === id),
      }}
    >
      <section aria-labelledby="village-stations-title" className="space-y-3">
        <h2 id="village-stations-title" className="text-2xl font-medium tracking-tight">
          Village stations
        </h2>

        <div className="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <div className={`${panel} space-y-4 divide-y divide-border`}>
            {groups.map(({ id, title }) => {
              const group = stations.filter((station) => station.group === id);
              return group.length ? (
                <div key={id} className="space-y-2 pt-3 first:pt-0">
                  <h3 className="font-medium">{title}</h3>
                  <ul className="grid grid-cols-2 gap-2 min-[360px]:grid-cols-3">
                    {group.map((station) => (
                      <li key={station.id} className="min-w-0">
                        <button
                          type="button"
                          id={`station-${station.id}`}
                          aria-pressed={selected.id === station.id}
                          aria-controls="station-current station-next"
                          onClick={() => select(station.id)}
                          className="group flex min-h-touch w-full scroll-mt-4 flex-col items-center gap-1 rounded-xl border border-transparent px-1 py-2 text-center hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring aria-pressed:border-ring/50 aria-pressed:bg-accent"
                        >
                          <StationStatus station={station} />
                          <Illustration
                            key={station.art?.src}
                            art={station.art}
                            variant="station"
                          />
                          <span className="break-words text-sm font-medium">{station.name}</span>
                          {(station.level !== null || station.mixedLevels) && (
                            <span className="text-xs tabular-nums text-muted-foreground">
                              {station.building && (
                                <span className="block">
                                  {station.building}
                                  <span className="sr-only">, </span>
                                </span>
                              )}
                              {station.mixedLevels ? "Levels vary" : `Level ${station.level}`}
                            </span>
                          )}
                          {!station.planning && station.building && (
                            <span className="text-xs text-muted-foreground">
                              {station.building}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
          </div>

          {equipment ? (
            <BlacksmithPanel view={equipment} accountId={accountId} />
          ) : (
            <>
              <article id="station-current" className={`${panel} flex flex-col gap-4`}>
                <div>
                  <h3 className="text-sm font-medium">Ongoing upgrade</h3>
                  <p className="text-sm text-muted-foreground">{selected.name}</p>
                </div>
                {current ? (
                  <>
                    <div className="flex min-w-0 items-center gap-4 lg:flex-col lg:items-stretch">
                      <div className="lg:grid lg:min-h-48 lg:place-items-center lg:rounded-xl lg:bg-background/45">
                        <Illustration key={current.targetArt?.src} art={current.targetArt} />
                      </div>
                      <div className="min-w-0">
                        <h4 className="break-words text-xl font-medium leading-tight tracking-tight sm:text-2xl">
                          {current.name}
                        </h4>
                        {current.to !== null && (
                          <p className="mt-1 text-sm text-muted-foreground">
                            {current.from === 0
                              ? `Build level ${current.to}`
                              : `Level ${current.from} → ${current.to}`}
                          </p>
                        )}
                        {selected.group === "builders" &&
                          current.to !== null &&
                          current.targetArt?.kind === "level" && (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Level {current.to} appearance
                            </p>
                          )}
                        <ArtLabel art={current.targetArt} />
                      </div>
                    </div>
                    <dl className="border-t border-border pt-4">
                      <dt className="text-xs text-muted-foreground">Time remaining</dt>
                      <dd className="text-2xl font-medium tabular-nums tracking-tight sm:text-3xl">
                        <TimeLeft at={current.finishAt} now={now} done="Ready" />
                      </dd>
                      <dt className="mt-3 text-xs text-muted-foreground">Finishes</dt>
                      <dd className="text-sm">{formatLocal(current.finishAt, timeZone)}</dd>
                    </dl>
                    {selected.planning && selected.laneId && reminders[selected.laneId] && (
                      <ReminderToggle
                        key={`${selected.laneId}:${reminders[selected.laneId]!.jobKey}`}
                        laneId={selected.laneId}
                        state={reminders[selected.laneId]!}
                        telegramLinked={telegramLinked}
                        paused={remindersPaused}
                      />
                    )}
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {selected.laneId
                      ? "No upgrade in progress."
                      : "Equipment has no timed upgrade queue."}
                  </p>
                )}
              </article>

              <article id="station-next" className={`${panel} space-y-3 lg:col-span-2`}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-medium">Next upgrade</h3>
                    <p className="text-sm text-muted-foreground">{selected.name}</p>
                  </div>
                  {!next && selected.laneId && selected.planning && (
                    <Link
                      href={`/dashboard/queue?lane=${selected.laneId}`}
                      prefetch={false}
                      scroll={false}
                      className={buttonVariants({ variant: "outline", size: "touch" })}
                    >
                      <Plus aria-hidden /> Plan upgrade
                    </Link>
                  )}
                </div>
                {next ? (
                  <div className="grid items-start gap-4 md:grid-cols-[minmax(220px,1fr)_minmax(0,1.5fr)]">
                    <div className="space-y-2">
                      <h4 className="break-words text-xl font-medium tracking-tight">
                        {next.name}
                      </h4>
                      <div className="flex items-center gap-3">
                        <figure className="text-center">
                          <Illustration
                            key={next.fromArt?.src}
                            art={next.fromArt}
                            variant="comparison"
                          />
                          <figcaption className="text-xs tabular-nums">
                            {next.from === 0 ? "New" : `Level ${next.from}`}
                          </figcaption>
                        </figure>
                        <ArrowRight aria-label="to" className="size-4 text-muted-foreground" />
                        <figure className="text-center">
                          <Illustration
                            key={next.targetArt?.src}
                            art={next.targetArt}
                            variant="comparison"
                          />
                          <figcaption className="text-xs tabular-nums">Level {next.to}</figcaption>
                        </figure>
                      </div>
                      <ArtLabel art={next.targetArt} />
                      <p className="text-sm text-muted-foreground">
                        {formatDuration(next.durationSec)} ·{" "}
                        {current ? `After ${current.name}` : "Builder ready"}
                      </p>
                      {next.stale && (
                        <p className="text-sm text-amber-800 dark:text-amber-300">
                          This upgrade was unavailable in your last export.
                        </p>
                      )}
                    </div>
                    <UpgradeLoot
                      key={next.id}
                      accountId={accountId}
                      resource={next.resource}
                      cost={next.cost}
                      balance={next.balance}
                      inline
                    />
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    {!selected.planning
                      ? "Event builder from your export, shown for information. It can't be planned."
                      : selected.laneId
                        ? "No upgrade planned for this station."
                        : "Equipment upgrades use ore in game."}
                  </p>
                )}
              </article>
            </>
          )}
        </div>
      </section>
      {children}
    </IslandSelection.Provider>
  );
}

function StationStatus({ station }: { station: Station }) {
  const status = !station.laneId ? "Equipment" : station.current ? "In progress" : "Ready";
  const tone =
    status === "In progress"
      ? "text-amber-800 dark:text-amber-300"
      : status === "Ready"
        ? "text-primary"
        : "text-muted-foreground";
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${tone}`}>
      {status !== "Equipment" && (
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-current" />
      )}
      {status}
    </span>
  );
}

function ArtLabel({ art }: { art: UpgradeArt | null }) {
  if (art?.kind !== "shared" && art?.kind !== "portrait") return null;
  return (
    <p className="text-xs text-muted-foreground">
      {art.kind === "portrait"
        ? "Item artwork shared across levels"
        : "Artwork shared across levels"}
    </p>
  );
}
