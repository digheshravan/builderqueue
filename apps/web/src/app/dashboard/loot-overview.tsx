import type { LootEstimate } from "@builderqueue/core";
import type { ReactNode } from "react";

export function LootOverview({
  estimates,
  queued,
  hasLoot,
  children,
}: {
  estimates: ReadonlyMap<string, LootEstimate>;
  queued: number;
  hasLoot: boolean;
  children: ReactNode;
}) {
  const counts = { green: 0, amber: 0, red: 0 };
  for (const estimate of estimates.values()) counts[estimate.status] += 1;
  const groups = [
    { title: "Enough loot", count: counts.green, color: "text-emerald-800 dark:text-emerald-300" },
    { title: "Close to target", count: counts.amber, color: "text-amber-800 dark:text-amber-300" },
    { title: "Needs farming", count: counts.red, color: "text-red-800 dark:text-red-300" },
    {
      title: "No estimate",
      count: Math.max(0, queued - estimates.size),
      color: "text-muted-foreground",
    },
  ];
  return (
    <section
      aria-labelledby="loot-forecast-title"
      className="space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <h3 id="loot-forecast-title" className="font-semibold">
        Loot forecast
      </h3>
      {hasLoot && queued > 0 ? (
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {groups.map(({ title, count, color }) => (
            <div key={title} className="min-w-0 rounded-lg bg-background p-3">
              <dt className="text-xs font-medium text-muted-foreground">{title}</dt>
              <dd className={`mt-1 text-xl font-semibold tabular-nums ${color}`}>{count}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">
          {hasLoot
            ? "Queue an upgrade to see its projected balance."
            : "Enter your current loot to see shortfalls before upgrades start."}
        </p>
      )}
      {children}
    </section>
  );
}
