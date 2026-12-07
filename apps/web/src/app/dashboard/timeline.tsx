import { DAY_SEC } from "@builderqueue/core";

export const TIMELINE_SEC = 14 * DAY_SEC;

export interface Bar {
  startAt: number;
  endAt: number;
  label: string;
  tone: "current" | "queued";
}

/** Bars over the next 14 days. The same information is listed as text under it. */
export function Timeline({ bars, now }: { bars: Bar[]; now: number }) {
  const percent = (t: number) => Math.min(100, Math.max(0, ((t - now) / TIMELINE_SEC) * 100));
  return (
    <div aria-hidden className="relative h-4 overflow-hidden rounded bg-zinc-100 dark:bg-zinc-900">
      {bars.map((bar, i) => (
        <div
          key={i}
          title={bar.label}
          style={{
            left: `${percent(bar.startAt)}%`,
            width: `${percent(bar.endAt) - percent(bar.startAt)}%`,
          }}
          className={`absolute inset-y-0 border-r-2 border-white dark:border-zinc-950 ${
            bar.tone === "current"
              ? "bg-zinc-700 dark:bg-zinc-300"
              : i % 2 === 0
                ? "bg-sky-500"
                : "bg-sky-300 dark:bg-sky-700"
          }`}
        />
      ))}
      <div className="absolute inset-y-0 left-1/2 w-px bg-zinc-400/60" />
    </div>
  );
}
