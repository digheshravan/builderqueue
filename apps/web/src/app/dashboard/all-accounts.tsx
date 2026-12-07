import { formatLocal } from "@builderqueue/core";
import type { loadAccountAvailability } from "@builderqueue/db";
import Link from "next/link";
import { TimeLeft } from "@/components/time-left";
import { laneLabel } from "@/lib/labels";

export function AllAccounts({
  lanes,
  now,
  timezone,
}: {
  lanes: Awaited<ReturnType<typeof loadAccountAvailability>>;
  now: number;
  timezone: string;
}) {
  return (
    <section className="space-y-3" aria-labelledby="all-accounts-title">
      <h2 id="all-accounts-title" className="text-2xl font-semibold">
        All accounts
      </h2>
      {lanes.length === 0 ? (
        <p className="text-sm">
          No lanes to show.{" "}
          <Link className="underline" href="/import">
            Import a village export
          </Link>
          .
        </p>
      ) : (
        <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          {lanes.map((lane) => (
            <li
              key={lane.id}
              className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <Link
                  href={`/dashboard?account=${lane.accountId}`}
                  className="font-medium underline"
                >
                  {lane.nickname}
                </Link>
                <span className="text-zinc-600 dark:text-zinc-400">
                  {" "}
                  · {laneLabel(lane.kind, lane.slot)}
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="tabular-nums">
                  <TimeLeft at={lane.freeAt} now={now} done="Free now" />
                  {lane.freeAt > now && <span> · {formatLocal(lane.freeAt, timezone)}</span>}
                </span>
                <Link className="underline" href={`/dashboard/queue?lane=${lane.id}`}>
                  Open queue
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
