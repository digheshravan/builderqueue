import {
  formatCompact,
  formatDuration,
  type DashboardStats,
  type Resource,
} from "@builderqueue/core";
import { TimeLeft } from "@/components/time-left";
import { RESOURCE_LABEL } from "@/lib/labels";

export function StatCards({ stats, now }: { stats: DashboardStats; now: number }) {
  const loot = Object.entries(stats.loot) as [Resource, number][];
  const next = stats.nextBuilderFreeSec;
  return (
    <dl className="grid grid-cols-2 gap-2 lg:grid-cols-4">
      <Card label="Next builder free">
        {next === null ? "–" : <TimeLeft at={now + next} now={now} />}
      </Card>
      <Card label="Lanes with a queue">
        {stats.queuedLanes} / {stats.totalLanes}
      </Card>
      <Card label="Loot needed, 14 days">
        {loot.length === 0 ? (
          "–"
        ) : (
          <ul className="text-sm font-medium">
            {loot.map(([resource, cost]) => (
              <li key={resource}>
                {formatCompact(cost)} {RESOURCE_LABEL[resource]}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card label="Idle builder time, 7 days">
        {stats.idleBuilderSec === 0 ? "none" : formatDuration(stats.idleBuilderSec)}
      </Card>
    </dl>
  );
}

function Card({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
      <dt className="text-xs text-zinc-500">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
