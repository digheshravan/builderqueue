import { formatDuration, formatLocal } from "@builderqueue/core/format";
import type {
  CostKey,
  Costs,
  ProgressGroup,
  ProgressRow,
  ProgressSection,
  ProgressStep,
  Village,
} from "@builderqueue/core";
import {
  ArrowUp,
  Check,
  Clock,
  Heart,
  Sparkles,
  Square,
  SquareCheck,
  Swords,
  Zap,
} from "lucide-react";
import Link from "next/link";
import { LevelBadge } from "../level-badge";
import { Illustration } from "../station-illustration";
import type { UpgradeArt } from "../upgrade-art";

const assetHost = "https://assets.clashk.ing/resources";
const costIcon: Record<CostKey, string | null> = {
  gold: `${assetHost}/gold.webp`,
  elixir: `${assetHost}/elixir.webp`,
  dark_elixir: `${assetHost}/dark_elixir.webp`,
  gems: `${assetHost}/gems.webp`,
  shiny_ore: `${assetHost}/shiny_ore.webp`,
  glowy_ore: `${assetHost}/glowy_ore.webp`,
  starry_ore: `${assetHost}/starry_ore.webp`,
  builder_gold: `${assetHost}/builder_gold.webp`,
  builder_elixir: `${assetHost}/builder_elixir.webp`,
  ore: null,
  unknown: null,
};
const costLabel: Record<CostKey, string> = {
  gold: "Gold",
  elixir: "Elixir",
  dark_elixir: "Dark Elixir",
  gems: "Gems",
  shiny_ore: "Shiny Ore",
  glowy_ore: "Glowy Ore",
  starry_ore: "Starry Ore",
  builder_gold: "Builder Gold",
  builder_elixir: "Builder Elixir",
  ore: "Ore",
  unknown: "Unknown resource",
};
/** Sections whose upgrades use Home Village builders (time can be split across them). */
const builderSections = new Set(["defenses", "traps", "army", "resources", "crafted"]);

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 });

/** Long totals: `1y 1mo`, `2mo 10d`, else `4d 18h`. */
function longDuration(sec: number) {
  const days = Math.floor(sec / 86_400);
  if (days >= 365) return `${Math.floor(days / 365)}y ${Math.floor((days % 365) / 30)}mo`;
  if (days >= 30) return `${Math.floor(days / 30)}mo ${days % 30}d`;
  return formatDuration(sec);
}

function sum(steps: ProgressStep[]) {
  const costs: Costs = {};
  let time = 0;
  for (const s of steps) {
    for (const [k, v] of Object.entries(s.costs) as [CostKey, number][])
      costs[k] = (costs[k] ?? 0) + v;
    time += s.durationSec;
  }
  return { costs, time };
}

function Amount({ kind, amount }: { kind: CostKey; amount: number }) {
  return (
    <span className="inline-flex items-center justify-end gap-1 tabular-nums">
      {costIcon[kind] ? (
        // eslint-disable-next-line @next/next/no-img-element -- tiny remote resource icon
        <img
          src={costIcon[kind]!}
          alt={costLabel[kind]}
          width={16}
          height={16}
          referrerPolicy="no-referrer"
          className="size-4 shrink-0"
        />
      ) : (
        <span className="text-xs text-muted-foreground">{costLabel[kind]}</span>
      )}
      {compact.format(amount)}
    </span>
  );
}

/** Costs as aligned amounts; several resources (ores) sit side by side. */
function CostCell({ costs }: { costs: Costs }) {
  const entries = (Object.entries(costs) as [CostKey, number][]).filter(([, v]) => v > 0);
  if (!entries.length) return <span className="text-muted-foreground">Free</span>;
  return (
    <span className="flex flex-wrap justify-end gap-x-3">
      {entries.map(([k, v]) => (
        <Amount key={k} kind={k} amount={v} />
      ))}
    </span>
  );
}

/** One line of the upgrades column: level · cost · time, in fixed columns. */
function StepLine({
  label,
  costs,
  time,
  supercharge = false,
}: {
  label: string;
  costs: Costs;
  time: number;
  supercharge?: boolean;
}) {
  return (
    <div className="grid w-fit max-w-full grid-cols-[6rem_minmax(8rem,max-content)_5.5rem] items-center gap-x-4">
      <span
        className={
          supercharge
            ? "inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-400"
            : "text-muted-foreground"
        }
      >
        {supercharge && <Zap aria-hidden className="size-3.5 fill-current" />}
        {label}
      </span>
      <CostCell costs={costs} />
      <span className="text-right tabular-nums text-muted-foreground">
        {time > 0 ? longDuration(time) : ""}
      </span>
    </div>
  );
}

function ModuleIcon({ name }: { name: string }) {
  const className = "size-4 shrink-0 text-muted-foreground";
  if (/hitpoints/i.test(name)) return <Heart aria-hidden className={className} />;
  if (/damage/i.test(name)) return <Swords aria-hidden className={className} />;
  return <Sparkles aria-hidden className={className} />;
}

function CopyRow({
  row,
  cap,
  label,
  now,
  timezone,
  hideSupercharges,
}: {
  row: ProgressRow;
  cap: number | null;
  /** Crafted Defense module name (e.g. "Damage"). */
  label?: string;
  now: number;
  timezone: string;
  hideSupercharges: boolean;
}) {
  const supercharge = hideSupercharges ? [] : row.supercharge;
  const maxed = cap !== null && row.level >= cap && !row.running;
  return (
    <li className="grid gap-x-4 gap-y-1.5 border-t border-border/60 py-2.5 first:border-t-0 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <div className="flex items-center gap-2">
        {label && <ModuleIcon name={label} />}
        <div className="min-w-0">
          {label && <p className="truncate text-xs text-muted-foreground">{label}</p>}
          <p className="flex items-baseline gap-1 tabular-nums">
            <LevelBadge level={row.level} isMax={maxed} />
            {cap !== null && !maxed && (
              <span className="text-xs text-muted-foreground">/ {cap}</span>
            )}
          </p>
        </div>
      </div>
      <div className="min-w-0 space-y-1 text-sm">
        {row.running && (
          <div className="space-y-1">
            <p className="flex items-center gap-1.5">
              <Clock aria-hidden className="size-3.5 text-primary" />
              Upgrading to {row.running.toLevel}
              <span className="text-muted-foreground">
                ·{" "}
                {row.running.finishAt <= now
                  ? "done"
                  : `done ${formatLocal(row.running.finishAt, timezone)}`}
              </span>
            </p>
            {row.running.progress !== null && (
              <div
                role="progressbar"
                aria-label={`Upgrade to level ${row.running.toLevel}`}
                aria-valuenow={row.running.progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-1.5 w-full max-w-sm overflow-hidden rounded-full bg-muted"
              >
                <div className="h-full bg-primary" style={{ width: `${row.running.progress}%` }} />
              </div>
            )}
          </div>
        )}
        {row.steps.length === 0 ? (
          !row.running &&
          (cap === null ? (
            <p className="text-muted-foreground">No level data for this item</p>
          ) : (
            <>
              <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
                <Check aria-hidden className="size-4" /> Fully upgraded
              </p>
              {supercharge.length > 0 && (
                <div className="mt-1 w-fit space-y-1 rounded-lg border border-sky-400/40 bg-sky-400/10 px-2.5 py-1.5">
                  <p className="text-xs font-medium text-sky-700 dark:text-sky-400">
                    Supercharge available
                  </p>
                  {supercharge.map((s) => (
                    <StepLine
                      key={s.level}
                      label={`Lvl ${s.level}`}
                      costs={s.costs}
                      time={s.durationSec}
                      supercharge
                    />
                  ))}
                </div>
              )}
            </>
          ))
        ) : row.steps.length <= 3 ? (
          row.steps.map((s) => (
            <StepLine key={s.level} label={`Lvl ${s.level}`} costs={s.costs} time={s.durationSec} />
          ))
        ) : (
          <details>
            <summary className="cursor-pointer list-none [&::-webkit-details-marker]:hidden">
              <StepLine
                label={`▸ ${row.steps.length} levels`}
                costs={sum(row.steps).costs}
                time={sum(row.steps).time}
              />
            </summary>
            <div className="mt-1 space-y-1 border-l border-border pl-3">
              {row.steps.map((s) => (
                <StepLine
                  key={s.level}
                  label={`Lvl ${s.level}`}
                  costs={s.costs}
                  time={s.durationSec}
                />
              ))}
            </div>
          </details>
        )}
      </div>
    </li>
  );
}

interface CardRow {
  row: ProgressRow;
  cap: number | null;
  label?: string;
}

function Card({
  title,
  subtitle,
  art,
  rows,
  remaining,
  supercharge,
  now,
  timezone,
  hideSupercharges,
}: {
  title: string;
  subtitle?: string | null;
  art: UpgradeArt | null;
  rows: CardRow[];
  remaining: ProgressGroup["remaining"];
  supercharge: ProgressGroup["supercharge"] | null;
  now: number;
  timezone: string;
  hideSupercharges: boolean;
}) {
  const maxed = remaining.upgrades === 0 && rows.every((r) => !r.row.running);
  return (
    <article
      className={`grid gap-x-5 gap-y-3 rounded-xl border bg-card p-4 md:grid-cols-[12rem_minmax(0,1fr)] ${maxed ? "border-amber-400/40" : "border-border"}`}
    >
      <header className="flex items-center gap-3 md:flex-col md:items-center md:text-center">
        <Illustration art={art} variant="comparison" />
        <div className="min-w-0 space-y-0.5">
          <h3 className="font-medium leading-tight">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          {remaining.upgrades > 0 && (
            <div className="space-y-0.5 pt-1 text-xs text-muted-foreground">
              <p>
                {remaining.upgrades} upgrade{remaining.upgrades === 1 ? "" : "s"}
              </p>
              <div className="flex justify-start md:justify-center">
                <CostCell costs={remaining.costs} />
              </div>
              {remaining.durationSec > 0 && <p>{longDuration(remaining.durationSec)}</p>}
            </div>
          )}
          {!hideSupercharges && supercharge && supercharge.upgrades > 0 && (
            <div className="space-y-0.5 pt-1 text-xs text-sky-700 dark:text-sky-400">
              <p className="flex items-center gap-1 md:justify-center">
                <Zap aria-hidden className="size-3.5 fill-current" />
                {supercharge.upgrades} supercharge{supercharge.upgrades === 1 ? "" : "s"}
              </p>
              <div className="flex justify-start text-muted-foreground md:justify-center">
                <CostCell costs={supercharge.costs} />
              </div>
              <p className="text-muted-foreground">{longDuration(supercharge.durationSec)}</p>
            </div>
          )}
        </div>
      </header>
      <ul>
        {rows.map((r, i) => (
          <CopyRow
            key={i}
            {...r}
            now={now}
            timezone={timezone}
            hideSupercharges={hideSupercharges}
          />
        ))}
      </ul>
    </article>
  );
}

/** Crafted Defenses: one card per defense, a row per module. */
function craftedCards(groups: ProgressGroup[]) {
  const byDefense = new Map<string, ProgressGroup[]>();
  for (const g of groups) {
    const key = g.subgroup ?? g.name;
    byDefense.set(key, [...(byDefense.get(key) ?? []), g]);
  }
  return [...byDefense].map(([defense, modules]) => {
    const remaining = { upgrades: 0, costs: {} as Costs, durationSec: 0 };
    for (const m of modules) {
      remaining.upgrades += m.remaining.upgrades;
      remaining.durationSec += m.remaining.durationSec;
      for (const [k, v] of Object.entries(m.remaining.costs) as [CostKey, number][])
        remaining.costs[k] = (remaining.costs[k] ?? 0) + v;
    }
    return {
      key: defense,
      title: defense,
      artKey: defense,
      remaining,
      supercharge: null,
      rows: modules.flatMap((m) =>
        m.rows.map((row) => ({
          row,
          cap: m.cap,
          label: m.name.startsWith(defense) ? m.name.slice(defense.length).trim() : m.name,
        })),
      ),
    };
  });
}

export function ProgressView({
  accountId,
  sections,
  section,
  art,
  builders,
  hideSupercharges,
  now,
  timezone,
  village = "home",
}: {
  accountId: string;
  village?: Village;
  sections: ProgressSection[];
  section: ProgressSection;
  art: Record<string, UpgradeArt | null>;
  builders: number;
  hideSupercharges: boolean;
  now: number;
  timezone: string;
}) {
  const sc = section.supercharge;
  const baseQuery = village === "builder" ? "&base=builder" : "";
  const hall = village === "builder" ? "Builder Hall" : "Town Hall";
  const sectionHref = (hide: boolean) =>
    `/dashboard/progress?account=${accountId}${baseQuery}&section=${section.key}${hide ? "&supercharges=hide" : ""}`;
  const split = builderSections.has(section.key) && builders > 1;
  const cards =
    section.key === "crafted"
      ? craftedCards(section.groups)
      : section.groups.map((g) => ({
          key: String(g.itemId),
          title: g.name,
          subtitle: g.subgroup,
          artKey: String(g.itemId),
          remaining: g.remaining,
          supercharge: g.supercharge,
          rows: g.rows.map((row) => ({ row, cap: g.cap })),
        }));

  return (
    <div className="space-y-5">
      <nav aria-label="Progress sections">
        <ul className="flex flex-wrap gap-1.5">
          {sections.map((s) => {
            const active = s.key === section.key;
            return (
              <li key={s.key} className="flex-auto">
                <Link
                  href={`/dashboard/progress?account=${accountId}${baseQuery}&section=${s.key}${hideSupercharges ? "&supercharges=hide" : ""}`}
                  aria-current={active ? "page" : undefined}
                  scroll={false}
                  className={`flex min-h-11 w-full flex-col items-center justify-center rounded-lg border px-2.5 py-1 text-sm transition-colors ${
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : s.running > 0
                        ? "border-amber-400/60 bg-amber-400/15 hover:bg-amber-400/25"
                        : "border-border bg-card hover:bg-muted"
                  }`}
                >
                  <span className="font-medium whitespace-nowrap">{s.label}</span>
                  {s.running > 0 && (
                    <span
                      className="inline-flex items-center text-xs"
                      aria-label={`${s.running} upgrading`}
                    >
                      <ArrowUp aria-hidden className="size-3" />({s.running})
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {section.groups.length === 0 ? (
        <Notice title={section.label}>Nothing in this section in your export.</Notice>
      ) : (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section aria-labelledby="progress-section-title" className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="progress-section-title" className="text-2xl font-medium tracking-tight">
                {section.label === "Crafted Def." ? "Crafted Defenses" : section.label}
              </h2>
              {sc.types > 0 && (
                <Link
                  href={sectionHref(!hideSupercharges)}
                  scroll={false}
                  role="switch"
                  aria-checked={hideSupercharges}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm hover:bg-muted"
                >
                  {hideSupercharges ? (
                    <SquareCheck aria-hidden className="size-5 text-primary" />
                  ) : (
                    <Square aria-hidden className="size-5 text-muted-foreground" />
                  )}
                  Hide supercharges
                </Link>
              )}
            </div>
            {sc.types > 0 && hideSupercharges && (
              <p className="flex items-center gap-1.5 text-sm text-sky-700 dark:text-sky-400">
                <Zap aria-hidden className="size-4 fill-current" />
                {sc.types} supercharge type{sc.types === 1 ? "" : "s"} available
              </p>
            )}
            {cards.map((c) => (
              <Card
                key={c.key}
                title={c.title}
                subtitle={"subtitle" in c ? c.subtitle : null}
                art={art[c.artKey] ?? null}
                rows={c.rows}
                remaining={c.remaining}
                supercharge={c.supercharge}
                now={now}
                timezone={timezone}
                hideSupercharges={hideSupercharges}
              />
            ))}
          </section>
          <aside
            aria-labelledby="remaining-title"
            className="space-y-3 rounded-xl border border-border bg-card p-4 lg:sticky lg:top-4"
          >
            <h2 id="remaining-title" className="text-lg font-medium">
              Remaining
            </h2>
            {section.remaining.upgrades === 0 ? (
              <p className="text-sm">Everything here is maxed for your {hall}.</p>
            ) : (
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Upgrades</dt>
                  <dd className="font-medium tabular-nums">{section.remaining.upgrades}</dd>
                </div>
                {(Object.entries(section.remaining.costs) as [CostKey, number][]).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">{costLabel[k]}</dt>
                    <dd className="font-medium">
                      <Amount kind={k} amount={v} />
                    </dd>
                  </div>
                ))}
                {section.remaining.durationSec > 0 && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Time</dt>
                    <dd className="text-right font-medium">
                      {longDuration(section.remaining.durationSec)}
                      {split && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          ≈ {longDuration(section.remaining.durationSec / builders)} with {builders}{" "}
                          builders
                        </span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
            )}
            {!hideSupercharges && sc.upgrades > 0 && (
              <div className="space-y-2 border-t border-border pt-3">
                <h3 className="flex items-center gap-1.5 font-medium">
                  <Zap aria-hidden className="size-4 fill-current text-sky-700 dark:text-sky-400" />
                  Supercharge
                </h3>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Levels</dt>
                    <dd className="font-medium tabular-nums">{sc.upgrades}</dd>
                  </div>
                  {(Object.entries(sc.costs) as [CostKey, number][]).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-3">
                      <dt className="text-muted-foreground">{costLabel[k]}</dt>
                      <dd className="font-medium">
                        <Amount kind={k} amount={v} />
                      </dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Time</dt>
                    <dd className="text-right font-medium">
                      {longDuration(sc.durationSec)}
                      {split && (
                        <span className="block text-xs font-normal text-muted-foreground">
                          ≈ {longDuration(sc.durationSec / builders)} with {builders} builders
                        </span>
                      )}
                    </dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  Your export doesn’t say which supercharges are done, so all are listed.
                </p>
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Up to the highest level your {hall} allows. Costs from game data, without boosts or
              in-game discounts.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}

function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-border bg-card p-6">
      <h2 className="text-2xl font-medium tracking-tight">{title}</h2>
      <p className="mt-1 text-sm text-muted-foreground">{children}</p>
    </section>
  );
}
