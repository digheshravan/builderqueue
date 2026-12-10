"use client";

import { formatCompact } from "@builderqueue/core/format";
import { parseLootAmount } from "@builderqueue/core/forecast";
import {
  planWalls,
  summarizeWalls,
  type WallCounts,
  type WallPlanMode,
  type WallSummary,
} from "@builderqueue/core/walls";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass, labelClass } from "@/components/ui/form-styles";
import { Illustration } from "../station-illustration";
import type { UpgradeArt } from "../upgrade-art";

const modes: { value: WallPlanMode; label: string; hint: string }[] = [
  { value: "max-first", label: "Max walls first", hint: "Finish the highest walls to max level." },
  {
    value: "cheapest-first",
    label: "Cheapest levels first",
    hint: "Raise the lowest walls first.",
  },
];

/** Max level, one below, then everything lower. */
const shades = ["bg-chart-1", "bg-chart-1/50", "bg-chart-2"];

export function WallPlanner({
  summary: initial,
  art = {},
  balances,
  builderBase = false,
}: {
  summary: WallSummary;
  art?: Record<number, UpgradeArt | null>;
  balances: { gold: number | null; elixir: number | null };
  /** Builder Base walls: builder gold or elixir, capped by the Builder Hall. */
  builderBase?: boolean;
}) {
  const gold$ = builderBase ? "builder gold" : "gold";
  const elixir$ = builderBase ? "builder elixir" : "elixir";
  const [counts, setCounts] = useState<WallCounts>(() =>
    Object.fromEntries(initial.groups.map((g) => [g.level, g.count])),
  );
  const [gold, setGold] = useState(balances.gold ? formatCompact(balances.gold) : "");
  const [elixir, setElixir] = useState(balances.elixir ? formatCompact(balances.elixir) : "");
  const [mode, setMode] = useState<WallPlanMode>("max-first");
  const [marked, setMarked] = useState(0);

  const summary = useMemo(
    () => summarizeWalls(counts, initial.maxLevel, initial.stepCost),
    [counts, initial.maxLevel, initial.stepCost],
  );
  const goldAmount = gold.trim() === "" ? 0 : parseLootAmount(gold);
  const elixirAmount = elixir.trim() === "" ? 0 : parseLootAmount(elixir);
  const valid = goldAmount !== null && elixirAmount !== null;
  const plan = valid
    ? planWalls(
        counts,
        summary.maxLevel,
        summary.stepCost,
        { gold: goldAmount, elixir: elixirAmount },
        mode,
      )
    : null;
  const shade = (level: number) => shades[Math.min(summary.maxLevel - level, 2)];

  return (
    <div className="grid items-start gap-5 lg:grid-cols-2">
      <section
        aria-labelledby="wall-summary-title"
        className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      >
        <h2 id="wall-summary-title" className="text-xl font-semibold tracking-tight">
          Your walls
        </h2>
        <dl className="grid grid-cols-3 gap-3">
          <Stat label="Walls" value={String(summary.total)} />
          <Stat label={`At level ${summary.maxLevel}`} value={String(summary.maxed)} />
          <Stat label="Cost to max" value={formatCompact(summary.totalToMax)} />
        </dl>
        <div aria-hidden className="flex h-3 overflow-hidden rounded-full bg-muted">
          {summary.groups.map((g) => (
            <div
              key={g.level}
              className={shade(g.level)}
              style={{ width: `${(g.count / summary.total) * 100}%` }}
            />
          ))}
        </div>
        <table className="w-full text-sm">
          <caption className="sr-only">Walls by level</caption>
          <thead className="text-left text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="py-2 font-medium">
                Level
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Walls
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Each to max
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                All to max
              </th>
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {summary.groups.map((g) => (
              <tr key={g.level} className="border-t border-border">
                <th scope="row" className="py-2 text-left font-medium">
                  <span className="inline-flex items-center gap-2">
                    <span aria-hidden className={`size-2.5 rounded-full ${shade(g.level)}`} />
                    <Illustration art={art[g.level] ?? null} variant="row" />
                    Level {g.level}
                  </span>
                </th>
                <td className="py-2 text-right">{g.count}</td>
                <td className="py-2 text-right">
                  {g.costToMax ? formatCompact(g.costToMax) : "Max"}
                </td>
                <td className="py-2 text-right">
                  {g.costToMax ? formatCompact(g.costToMax * g.count) : "—"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-xs text-muted-foreground">
          Walls take {gold$} or {elixir$}. Max level follows your{" "}
          {builderBase ? "Builder Hall" : "Town Hall"}.
        </p>
      </section>

      <section
        aria-labelledby="wall-plan-title"
        className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5"
      >
        <h2 id="wall-plan-title" className="text-xl font-semibold tracking-tight">
          Plan with spare loot
        </h2>
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Spare {gold$}
            <input
              className={fieldClass}
              inputMode="decimal"
              placeholder="250M"
              value={gold}
              onChange={(e) => setGold(e.target.value)}
              aria-invalid={goldAmount === null || undefined}
            />
          </label>
          <label className={labelClass}>
            Spare {elixir$}
            <input
              className={fieldClass}
              inputMode="decimal"
              placeholder="100M"
              value={elixir}
              onChange={(e) => setElixir(e.target.value)}
              aria-invalid={elixirAmount === null || undefined}
            />
          </label>
        </div>
        {!valid && (
          <p role="alert" className="text-sm text-destructive">
            Enter whole amounts or shorthand such as 250M.
          </p>
        )}
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Plan</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {modes.map((m) => (
              <label
                key={m.value}
                className="flex min-h-touch cursor-pointer gap-3 rounded-lg border border-border p-3 has-checked:border-primary has-checked:bg-accent/40"
              >
                <input
                  type="radio"
                  name="wall-mode"
                  value={m.value}
                  checked={mode === m.value}
                  onChange={() => setMode(m.value)}
                  className="mt-1 accent-primary"
                />
                <span>
                  <span className="block text-sm font-medium">{m.label}</span>
                  <span className="block text-xs text-muted-foreground">{m.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {plan && (
          <div className="space-y-3 border-t border-border pt-4" aria-live="polite">
            {plan.steps.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {summary.maxed === summary.total
                  ? "Every wall is at max level."
                  : goldAmount === 0 && elixirAmount === 0
                    ? `Enter your spare ${gold$} or ${elixir$} to plan.`
                    : "Not enough loot for the next wall upgrade."}
              </p>
            ) : (
              <>
                <ul className="space-y-2">
                  {plan.steps.map((s) => (
                    <li
                      key={s.from}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/40 px-3 py-2 text-sm"
                    >
                      <span className="flex items-center gap-1 font-medium tabular-nums">
                        <Illustration art={art[s.from] ?? null} variant="row" />
                        <span aria-hidden className="text-muted-foreground">
                          →
                        </span>
                        <Illustration art={art[s.to] ?? null} variant="row" />
                        <span className="ml-1">
                          {s.count} {s.count === 1 ? "wall" : "walls"} · L{s.from} → L{s.to}
                        </span>
                      </span>
                      <span className="text-muted-foreground tabular-nums">
                        {[
                          s.gold && `${formatCompact(s.gold)} ${gold$}`,
                          s.elixir && `${formatCompact(s.elixir)} ${elixir$}`,
                        ]
                          .filter(Boolean)
                          .join(" + ")}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-sm tabular-nums">
                  Spends {formatCompact(plan.spent.gold)} {gold$} and{" "}
                  {formatCompact(plan.spent.elixir)} {elixir$}. Left over:{" "}
                  {formatCompact(plan.left.gold)} {gold$}, {formatCompact(plan.left.elixir)}{" "}
                  {elixir$}.
                </p>
                <Button
                  size="touch"
                  onClick={() => {
                    setCounts(plan.after);
                    setMarked((n) => n + plan.steps.reduce((s, step) => s + step.count, 0));
                  }}
                >
                  Mark as done
                </Button>
              </>
            )}
            {marked > 0 && (
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {marked} wall {marked === 1 ? "upgrade" : "upgrades"} marked done. This resets when
                you reload; import a new export to save it.
                <Button
                  variant="link"
                  size="sm"
                  onClick={() => {
                    setCounts(Object.fromEntries(initial.groups.map((g) => [g.level, g.count])));
                    setMarked(0);
                  }}
                >
                  Reset to export
                </Button>
              </p>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-muted/40 p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
