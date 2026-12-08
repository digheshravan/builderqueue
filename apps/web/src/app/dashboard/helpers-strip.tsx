import { formatLocal, type ParsedExport } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { TimeLeft } from "@/components/time-left";
import { dashboardHelpers } from "./helper-assignment";
import { HelperStationLink } from "./helper-station-link";
import { Illustration } from "./station-illustration";

export function HelpersStrip({
  parsed,
  lanes,
  now,
  timezone,
}: {
  parsed: ParsedExport | null;
  lanes: readonly StoredPlanLane[];
  now: number;
  timezone: string;
}) {
  const helpers = dashboardHelpers(parsed, lanes, now);
  return (
    <section className="space-y-2" aria-labelledby="helpers-title">
      <h2 id="helpers-title" className="text-lg font-semibold tracking-tight">
        Helpers
      </h2>
      <ul className="grid grid-cols-2 items-stretch gap-3">
        {helpers.map(({ itemId, name, portrait, state, assignment }) => (
          <li key={itemId} className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4">
            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
              <div className="w-fit rounded-lg bg-accent/50">
                <Illustration art={{ src: portrait, kind: "portrait" }} variant="comparison" />
              </div>
              <div className="min-w-0">
                <h3 className="break-words text-sm font-semibold sm:text-base">{name}</h3>
                <p className="text-xs text-muted-foreground">
                  {state && state.level > 0 ? `Level ${state.level}` : "Level unavailable"}
                </p>
              </div>
            </div>
            <dl className="mt-3 grid gap-3 border-t border-border pt-3 lg:grid-cols-2">
              <div className="min-w-0 space-y-0.5">
                <dt className="text-xs text-muted-foreground">Cooldown</dt>
                <dd className="break-words text-sm font-medium tabular-nums">
                  {!state || state.cooldownSec === null ? (
                    "Unavailable"
                  ) : (
                    <time
                      dateTime={new Date(state.readyAt * 1000).toISOString()}
                      title={formatLocal(state.readyAt, timezone)}
                    >
                      <TimeLeft at={state.readyAt} now={now} done="Ready" />
                    </time>
                  )}
                </dd>
              </div>
              <div className="min-w-0 space-y-0.5">
                <dt className="text-xs text-muted-foreground">Assignment</dt>
                <dd className="break-words text-sm">
                  {assignment ? (
                    <>
                      <span className="block font-medium">
                        {assignment.upgrade}{" "}
                        <span className="tabular-nums">
                          L{assignment.from} → L{assignment.to}
                        </span>
                      </span>
                      {assignment.lane && (
                        <HelperStationLink id={assignment.lane.id} label={assignment.lane.label} />
                      )}
                      {assignment.shiftEnd !== null && (
                        <span className="block text-xs text-muted-foreground">
                          Shift remaining ·{" "}
                          <TimeLeft at={assignment.shiftEnd} now={now} done="Ended" />
                        </span>
                      )}
                      {assignment.recurring && (
                        <span className="block text-xs text-muted-foreground">Keep assigned</span>
                      )}
                    </>
                  ) : (
                    <span className="text-muted-foreground">Unavailable in export</span>
                  )}
                </dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  );
}
