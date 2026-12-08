import { formatLocal, staticData, type HelperState } from "@builderqueue/core";
import { Hourglass } from "lucide-react";
import { TimeLeft } from "@/components/time-left";

export function HelpersStrip({
  helpers,
  now,
  timezone,
}: {
  helpers: readonly HelperState[];
  now: number;
  timezone: string;
}) {
  return (
    <section className="space-y-2" aria-labelledby="helpers-title">
      <h2 id="helpers-title" className="text-lg font-semibold tracking-tight">
        Helpers
      </h2>
      {helpers.length === 0 ? (
        <p className="text-sm text-muted-foreground">The latest export has no helpers.</p>
      ) : (
        <ul className="grid divide-y divide-border overflow-hidden rounded-xl border border-border bg-card sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {helpers.map((helper) => (
            <li
              key={helper.itemId}
              className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 text-sm"
            >
              <span className="flex min-w-0 items-center gap-2 font-medium">
                <Hourglass aria-hidden className="size-4 shrink-0 text-zinc-500" />
                {staticData.nameOf(helper.itemId).name}
              </span>
              <span className="tabular-nums text-muted-foreground">
                {helper.cooldownSec === null ? (
                  "Cooldown unavailable"
                ) : (
                  <time
                    dateTime={new Date(helper.readyAt * 1000).toISOString()}
                    title={formatLocal(helper.readyAt, timezone)}
                  >
                    <TimeLeft at={helper.readyAt} now={now} done="Ready" />
                  </time>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
