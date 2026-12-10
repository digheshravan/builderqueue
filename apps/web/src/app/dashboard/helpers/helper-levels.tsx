import type { HelperProgress } from "@builderqueue/core";
import { Illustration } from "../station-illustration";
import { LevelBadge } from "../level-badge";

const portraits: Record<number, string> = {
  93000000: "https://assets.clashk.ing/helpers/builder_s_apprentice/portrait.webp",
  93000001: "https://assets.clashk.ing/helpers/lab_assistant.webp",
  93000002: "https://assets.clashk.ing/helpers/alchemist.webp",
};
const gemIcon = "https://assets.clashk.ing/resources/gems.webp";
const gems = new Intl.NumberFormat("en-IN");

function Gems({ amount }: { amount: number }) {
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      {/* eslint-disable-next-line @next/next/no-img-element -- tiny remote icon */}
      <img
        src={gemIcon}
        alt=""
        width={16}
        height={16}
        referrerPolicy="no-referrer"
        className="size-4"
      />
      {amount === 0 ? "Free" : gems.format(amount)}
    </span>
  );
}

export function HelperLevels({ helpers }: { helpers: HelperProgress[] }) {
  const total = helpers.reduce((sum, h) => sum + h.gemsToMax, 0);
  return (
    <section aria-labelledby="helper-levels-title" className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="helper-levels-title" className="text-2xl font-semibold tracking-tight">
            Helper levels
          </h2>
          <p className="text-sm text-muted-foreground">
            Helpers are upgraded with gems. Each row is the cost to reach that level.
          </p>
        </div>
        {total > 0 && (
          <p className="text-sm">
            All helpers to max:{" "}
            <strong>
              <Gems amount={total} />
            </strong>
          </p>
        )}
      </div>
      <div className="grid items-start gap-4 md:grid-cols-3">
        {helpers.map((h) => (
          <article
            key={h.itemId}
            className={`rounded-xl border bg-card p-4 ${h.isMax ? "border-amber-400/50" : "border-border"}`}
          >
            <header className="flex items-center gap-3">
              <Illustration
                art={{ src: portraits[h.itemId] ?? "", kind: "portrait" }}
                variant="comparison"
              />
              <div className="min-w-0 space-y-1">
                <h3 className="font-semibold">{h.name}</h3>
                <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  {h.level > 0 ? (
                    <>
                      Level <LevelBadge level={h.level} isMax={h.isMax} />
                      {!h.isMax && <span>of {h.maxLevel}</span>}
                    </>
                  ) : (
                    "Not unlocked"
                  )}
                </p>
              </div>
            </header>
            {!h.isMax && (
              <>
                <table className="mt-4 w-full text-sm">
                  <caption className="sr-only">{h.name} levels still to buy</caption>
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="pb-1 font-medium">
                        Level
                      </th>
                      <th scope="col" className="pb-1 font-medium">
                        Town Hall
                      </th>
                      <th scope="col" className="pb-1 text-right font-medium">
                        Gems
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {h.steps.map((s) => (
                      <tr key={s.level} className="border-t border-border/60">
                        <td className="py-1.5 tabular-nums">{s.level}</td>
                        <td className="py-1.5 tabular-nums">{s.thRequired ?? "—"}</td>
                        <td className="py-1.5 text-right">
                          <Gems amount={s.gems} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="mt-3 flex justify-between border-t border-border pt-2 text-sm font-semibold">
                  <span>To max</span>
                  <Gems amount={h.gemsToMax} />
                </p>
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}
