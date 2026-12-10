import {
  formatCompact,
  formatDuration,
  type DashboardStats,
  type Resource,
} from "@builderqueue/core";
import { RESOURCE_LABEL } from "@/lib/labels";

export function StatCards({
  stats,
  showBuilderIdle = true,
}: {
  stats: DashboardStats;
  showBuilderIdle?: boolean;
}) {
  const loot = Object.entries(stats.loot) as [Resource, number][];
  return (
    <dl className="grid gap-3 border-t border-border pt-4 min-[360px]:grid-cols-3 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-6">
      <div>
        <dt className="text-xs leading-5 text-hero-muted">Lanes queued</dt>
        <dd className="mt-1 font-semibold tabular-nums">
          {stats.queuedLanes} / {stats.totalLanes}
        </dd>
      </div>
      {showBuilderIdle && (
        <div>
          <dt className="text-xs leading-5 text-hero-muted">Builder idle · 7d</dt>
          <dd className="mt-1 font-semibold tabular-nums">
            {stats.idleBuilderSec === 0 ? "None" : formatDuration(stats.idleBuilderSec)}
          </dd>
        </div>
      )}
      <div>
        <dt className="text-xs leading-5 text-hero-muted">Loot needed · 14d</dt>
        <dd className="mt-1 text-sm font-semibold tabular-nums">
          {loot.length ? (
            <ul className="space-y-0.5">
              {loot.map(([resource, cost]) => (
                <li key={resource}>
                  {formatCompact(cost)} {RESOURCE_LABEL[resource]}
                </li>
              ))}
            </ul>
          ) : (
            "None queued"
          )}
        </dd>
      </div>
    </dl>
  );
}
