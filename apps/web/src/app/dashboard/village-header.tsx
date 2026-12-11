import { formatLocal, type DashboardStats, type Village } from "@builderqueue/core";
import { BadgeCheck, ChevronLeft, Upload } from "lucide-react";
import Link from "next/link";
import { TimeLeft } from "@/components/time-left";
import { buttonVariants } from "@/components/ui/button";
import { hallArtwork } from "./hall-art";
import { HallImage } from "./hall-image";
import { PlannerTabs, tabHref, tabsFor, type PlannerTab } from "./planner-tabs";
import { StatCards } from "./stat-cards";

interface Props {
  id: string;
  nickname: string;
  tag: string;
  verified: boolean;
  exportedAt: number | null;
  timezone: string;
  village: Village;
  level: number | null;
  nextFreeAt: number | null;
  now: number;
  stats: DashboardStats;
  /** The planner tab being shown; Upgrades on the dashboard itself. */
  current?: PlannerTab;
}

export function VillageHeader({
  id,
  nickname,
  tag,
  verified,
  exportedAt,
  timezone,
  village,
  level,
  nextFreeAt,
  now,
  stats,
  current = "upgrades",
}: Props) {
  const hall = village === "builder" ? "Builder Hall" : "Town Hall";
  const hallLabel = level === null ? hall : `${hall} ${level}`;
  const src = hallArtwork(village, level);
  // Switching village keeps the open tab when the other village has it.
  const switchHref = (to: Village) =>
    tabHref(tabsFor(to).some((t) => t.key === current) ? current : "upgrades", id, to);

  return (
    <section
      aria-labelledby="village-title"
      className="space-y-4 rounded-2xl border border-border bg-hero p-4 text-hero-text sm:p-6"
    >
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="min-w-0">
          <Link
            href="/dashboard"
            className="inline-flex min-h-touch items-center gap-1 text-sm font-medium text-muted-foreground transition-colors duration-[var(--motion-quick)] hover:text-foreground"
          >
            <ChevronLeft aria-hidden className="size-4" /> All villages
          </Link>
          <h1 id="village-title" className="break-words text-4xl font-medium tracking-tight">
            {nickname}
          </h1>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-hero-muted">
            {nickname !== tag && <span className="font-mono">{tag}</span>}
            {verified && (
              <span className="inline-flex items-center gap-1">
                <BadgeCheck aria-hidden className="size-4" /> Verified
              </span>
            )}
            {exportedAt !== null && <span>Exported {formatLocal(exportedAt, timezone)}</span>}
          </p>
        </div>
        <Link href="/import" className={buttonVariants({ variant: "outline", size: "touch" })}>
          <Upload aria-hidden /> Import export
        </Link>
      </div>
      <nav aria-label="Village type" className="flex flex-wrap gap-1">
        <Link
          href={switchHref("home")}
          aria-current={village === "home" ? "page" : undefined}
          className={buttonVariants({
            variant: village === "home" ? "secondary" : "ghost",
            size: "touch",
          })}
        >
          Home Village
        </Link>
        <Link
          href={switchHref("builder")}
          aria-current={village === "builder" ? "page" : undefined}
          className={buttonVariants({
            variant: village === "builder" ? "secondary" : "ghost",
            size: "touch",
          })}
        >
          Builder Base
        </Link>
      </nav>
      <PlannerTabs accountId={id} current={current} village={village} />
      <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="grid grid-cols-[minmax(5rem,9rem)_minmax(0,1fr)] items-center gap-4">
          <HallImage key={src ?? hall} src={src} label={hallLabel} />
          <div>
            <h2 className="text-2xl font-medium tracking-tight">{hallLabel}</h2>
            {level === null && (
              <p className="text-sm text-hero-muted">
                {village === "builder"
                  ? "Your export has no Builder Base data."
                  : "Import a village export to detect your Town Hall level."}
              </p>
            )}
            {nextFreeAt !== null && (
              <div className="mt-2">
                <p className="text-xs text-hero-muted">Next builder</p>
                <p className="text-lg font-medium tabular-nums">
                  <TimeLeft at={nextFreeAt} now={now} done="Free now" />
                </p>
              </div>
            )}
          </div>
        </div>
        <StatCards stats={stats} showBuilderIdle={village === "home"} />
      </div>
    </section>
  );
}
