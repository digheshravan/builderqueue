"use client";

import { formatLocal } from "@builderqueue/core/format";
import {
  MAX_POTIONS,
  potionPrediction,
  type PotionKind,
  type SpeedupResult,
} from "@builderqueue/core/speedups";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Illustration } from "../station-illustration";
import type { UpgradeArt } from "../upgrade-art";

export interface SpeedupLane {
  id: string;
  kind: "builder" | "lab" | "pet";
  label: string;
  upgrade: string | null;
  toLevel: number | null;
  finishAt: number | null;
  remainingSec: number;
  art: UpgradeArt | null;
}

export interface HelperCard {
  itemId: number;
  name: string;
  portrait: string;
  kind: "builder" | "lab";
  level: number;
  readyAt: number | null;
  assignedLaneId: string | null;
  predictions: Record<string, SpeedupResult & { sessions: number }>;
}

const potionArt = "https://assets.clashk.ing/magic_items";

const potions: {
  kind: PotionKind;
  name: string;
  lane: SpeedupLane["kind"];
  effect: string;
}[] = [
  {
    kind: "builder",
    name: "Builder Potion",
    lane: "builder",
    effect: "Builders 10× for 1 hour: 9 hours off each running upgrade.",
  },
  {
    kind: "research",
    name: "Research Potion",
    lane: "lab",
    effect: "Laboratory 24× for 1 hour: 23 hours off research.",
  },
  {
    kind: "pet",
    name: "Pet Potion",
    lane: "pet",
    effect: "Pet House 24× for 1 hour: 23 hours off the pet upgrade.",
  },
];

/** `45h`, `26h 46m`, `41m`: hours without rolling into days. */
function hours(sec: number): string {
  const total = Math.max(0, Math.round(sec / 60));
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function SpeedupsView({
  lanes,
  helpers,
  now,
  timezone,
}: {
  lanes: SpeedupLane[];
  helpers: HelperCard[];
  now: number;
  timezone: string;
}) {
  const at = (sec: number) => formatLocal(now + sec, timezone);
  return (
    <>
      <section aria-labelledby="helpers-title" className="space-y-3">
        <div>
          <h2 id="helpers-title" className="text-2xl font-semibold tracking-tight">
            Helper predictions
          </h2>
          <p className="text-sm text-muted-foreground">
            A helper works 1 hour, then rests 24 hours. Each shift takes off as many hours as its
            level.
          </p>
        </div>
        <div className="grid items-start gap-5">
          {helpers.map((h) => (
            <HelperPanel
              key={h.itemId}
              helper={h}
              lanes={lanes.filter((l) => l.kind === h.kind)}
              at={at}
              timezone={timezone}
              now={now}
            />
          ))}
        </div>
      </section>
      <PotionPanel lanes={lanes} at={at} />
    </>
  );
}

function HelperPanel({
  helper,
  lanes,
  at,
  timezone,
  now,
}: {
  helper: HelperCard;
  lanes: SpeedupLane[];
  at: (sec: number) => string;
  timezone: string;
  now: number;
}) {
  const running = lanes.filter((l) => l.finishAt !== null);
  const best = [...running].sort(
    (a, b) => (helper.predictions[b.id]?.savedSec ?? 0) - (helper.predictions[a.id]?.savedSec ?? 0),
  )[0];
  const [chosen, setChosen] = useState(helper.assignedLaneId ?? best?.id ?? null);
  const choosable = helper.kind === "builder" && running.length > 1;
  const chosenLane = running.find((l) => l.id === chosen) ?? (choosable ? undefined : running[0]);
  const predictable = helper.readyAt !== null && helper.level > 0;

  return (
    <article className="min-w-0 space-y-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <header className="flex items-center gap-3">
        <span className="rounded-lg bg-accent/50">
          <Illustration art={{ src: helper.portrait, kind: "portrait" }} variant="comparison" />
        </span>
        <div className="min-w-0">
          <h3 className="text-lg font-semibold">{helper.name}</h3>
          <p className="text-sm text-muted-foreground">
            {helper.level > 0
              ? `Level ${helper.level} · ${helper.level}h per shift`
              : "Level unavailable"}
            {helper.readyAt !== null &&
              (helper.readyAt <= now
                ? " · ready now"
                : ` · next help ${formatLocal(helper.readyAt, timezone)}`)}
          </p>
        </div>
      </header>
      {!predictable ? (
        <p className="text-sm text-muted-foreground">
          Your export has no cooldown for this helper, so its help can’t be predicted.
        </p>
      ) : running.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing is upgrading for it to help.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[34rem] text-sm">
              <caption className="sr-only">{helper.name} on each upgrade</caption>
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 font-medium">
                    Upgrade
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    Finishes
                  </th>
                  <th scope="col" className="py-2 font-medium">
                    With helper
                  </th>
                  <th scope="col" className="py-2 text-right font-medium">
                    Sooner
                  </th>
                  {choosable && (
                    <th scope="col" className="py-2">
                      <span className="sr-only">Assign</span>
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {running.map((l) => {
                  const p = helper.predictions[l.id];
                  const selected = chosenLane?.id === l.id;
                  return (
                    <tr
                      key={l.id}
                      className={`border-t border-border ${selected ? "bg-accent/40" : ""}`}
                    >
                      <th scope="row" className="py-2 pr-2 text-left font-normal">
                        <LaneName lane={l} />
                      </th>
                      <td className="py-2 pr-2">{at(l.remainingSec)}</td>
                      <td className="py-2 pr-2">{p ? at(p.finishInSec) : "—"}</td>
                      <td className="py-2 text-right">
                        {p ? (
                          <>
                            <span className="block font-medium">{hours(p.savedSec)}</span>
                            <span className="block text-xs text-muted-foreground">
                              {p.sessions} {p.sessions === 1 ? "shift" : "shifts"}
                            </span>
                          </>
                        ) : (
                          "—"
                        )}
                      </td>
                      {choosable && (
                        <td className="py-2 pl-2 text-right">
                          <Button
                            size="sm"
                            variant={selected ? "default" : "outline"}
                            aria-pressed={selected}
                            onClick={() => setChosen(l.id)}
                          >
                            {selected ? "Assigned" : "Assign"}
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {chosenLane && helper.predictions[chosenLane.id] && (
            <p className="text-sm" aria-live="polite">
              On <span className="font-medium">{chosenLane.label}</span> it saves{" "}
              <span className="font-medium tabular-nums">
                {hours(helper.predictions[chosenLane.id]!.savedSec)}
              </span>
              .
              {choosable && best && best.id !== chosenLane.id && (
                <>
                  {" "}
                  {best.label} saves the most ({hours(helper.predictions[best.id]!.savedSec)}).
                </>
              )}
              {choosable && helper.assignedLaneId && helper.assignedLaneId !== chosenLane.id && (
                <span className="block text-xs text-muted-foreground">
                  This is a what-if: reassign the helper in game to use it.
                </span>
              )}
            </p>
          )}
        </>
      )}
    </article>
  );
}

function PotionPanel({ lanes, at }: { lanes: SpeedupLane[]; at: (sec: number) => string }) {
  const [counts, setCounts] = useState<Record<PotionKind, number>>({
    builder: 0,
    research: 0,
    pet: 0,
  });
  const kindOf = (lane: SpeedupLane["kind"]) => potions.find((p) => p.lane === lane)!.kind;
  const results = lanes.map((l) => ({
    lane: l,
    r: potionPrediction(l.remainingSec, kindOf(l.kind), counts[kindOf(l.kind)]),
  }));

  return (
    <section aria-labelledby="potions-title" className="space-y-3">
      <div>
        <h2 id="potions-title" className="text-2xl font-semibold tracking-tight">
          Potion what-if
        </h2>
        <p className="text-sm text-muted-foreground">
          Up to {MAX_POTIONS} of each, drunk back to back from now, on the upgrades running now.
          Helpers aren’t included here.
        </p>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {potions.map((p) => {
          const affected = results.filter(({ lane }) => lane.kind === p.lane);
          const n = counts[p.kind];
          const idle = affected.every(({ lane }) => lane.finishAt === null);
          const wasted = Math.max(0, ...affected.map(({ r }) => r.wasted));
          return (
            <article key={p.kind} className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center gap-3">
                <Illustration
                  art={{ src: `${potionArt}/${p.kind}_potion.webp`, kind: "portrait" }}
                  variant="comparison"
                />
                <div className="min-w-0">
                  <h3 className="font-semibold">{p.name}</h3>
                  <p className="text-xs text-muted-foreground">{p.effect}</p>
                </div>
              </div>
              <div className="flex items-center gap-3" role="group" aria-label={`${p.name} count`}>
                <Button
                  variant="outline"
                  size="touch-icon"
                  aria-label={`One fewer ${p.name}`}
                  disabled={n === 0}
                  onClick={() => setCounts((c) => ({ ...c, [p.kind]: c[p.kind] - 1 }))}
                >
                  <Minus aria-hidden />
                </Button>
                <output
                  className="min-w-8 text-center text-2xl font-semibold tabular-nums"
                  aria-live="polite"
                >
                  {n}
                </output>
                <Button
                  variant="outline"
                  size="touch-icon"
                  aria-label={`One more ${p.name}`}
                  disabled={n === MAX_POTIONS}
                  onClick={() => setCounts((c) => ({ ...c, [p.kind]: c[p.kind] + 1 }))}
                >
                  <Plus aria-hidden />
                </Button>
              </div>
              {n > 0 && idle && (
                <p className="text-sm text-destructive">
                  Nothing is upgrading here, so it would be wasted.
                </p>
              )}
              {n > 0 && !idle && wasted > 0 && (
                <p className="text-sm text-destructive">
                  {wasted} would be wasted: the upgrade finishes first.
                </p>
              )}
            </article>
          );
        })}
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card p-4">
        <table className="w-full min-w-[34rem] text-sm">
          <caption className="sr-only">Finish times with potions</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-medium">
                Upgrade
              </th>
              <th scope="col" className="py-2 font-medium">
                Finishes
              </th>
              <th scope="col" className="py-2 font-medium">
                With potions
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Sooner
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {results.map(({ lane, r }) => (
              <tr key={lane.id} className="border-t border-border">
                <th scope="row" className="py-2 pr-2 text-left font-normal">
                  <LaneName lane={lane} />
                </th>
                <td className="py-2 pr-2">
                  {lane.finishAt === null ? "—" : at(lane.remainingSec)}
                </td>
                <td className="py-2 pr-2">{lane.finishAt === null ? "—" : at(r.finishInSec)}</td>
                <td className="py-2 text-right font-medium">
                  {r.savedSec > 0 ? hours(r.savedSec) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border">
              <th scope="row" colSpan={3} className="py-2 text-left font-medium">
                Total time saved
              </th>
              <td className="py-2 text-right font-semibold tabular-nums">
                {hours(results.reduce((s, { r }) => s + r.savedSec, 0))}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

function LaneName({ lane }: { lane: SpeedupLane }) {
  return (
    <span className="flex items-center gap-2">
      <Illustration art={lane.art} variant="row" />
      <span className="min-w-0">
        <span className="block font-medium">{lane.label}</span>
        <span className="block text-xs text-muted-foreground">
          {lane.upgrade
            ? `${lane.upgrade}${lane.toLevel !== null ? ` → L${lane.toLevel}` : ""}`
            : "Idle"}
        </span>
      </span>
    </span>
  );
}
