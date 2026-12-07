import { formatLocal, staticData, type HelperState } from "@builderqueue/core";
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
    <section aria-labelledby="helpers-title">
      <h2 id="helpers-title" className="mb-2 font-semibold">
        Helpers
      </h2>
      {helpers.length === 0 ? (
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          The latest export has no helpers.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {helpers.map((helper) => (
            <li
              key={helper.itemId}
              className="rounded-lg border border-zinc-200 px-3 py-2 text-sm dark:border-zinc-800"
            >
              <p className="font-medium">{staticData.nameOf(helper.itemId).name}</p>
              <p className="text-zinc-600 dark:text-zinc-400">
                {helper.cooldownSec === null ? (
                  "Cooldown unavailable"
                ) : (
                  <>
                    <TimeLeft at={helper.readyAt} now={now} done="Ready" />
                    {helper.readyAt > now && (
                      <span> · {formatLocal(helper.readyAt, timezone)}</span>
                    )}
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
