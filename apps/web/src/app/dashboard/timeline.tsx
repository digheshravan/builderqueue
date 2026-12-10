export const priorityTones = [
  { bar: "bg-sky-500", label: "bg-sky-500/15 text-sky-900 dark:text-sky-200" },
  { bar: "bg-violet-500", label: "bg-violet-500/15 text-violet-900 dark:text-violet-200" },
  { bar: "bg-orange-500", label: "bg-orange-500/15 text-orange-900 dark:text-orange-200" },
];

export const currentTone = {
  bar: "bg-emerald-500",
  label: "bg-emerald-500/15 text-emerald-900 dark:text-emerald-200",
};

interface Bar {
  startAt: number;
  endAt: number;
  label: string;
  color: string;
}

/**
 * The complete lane schedule. A minimum segment width keeps short jobs identifiable.
 * One segment would fill the bar and read as finished, so the bar needs at least two.
 */
export function Timeline({ bars }: { bars: Bar[] }) {
  const visible = bars.filter(({ startAt, endAt }) => endAt > startAt);
  if (visible.length < 2) return null;
  return (
    <div aria-hidden className="space-y-1">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>Now</span>
        <span>Plan ends</span>
      </div>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full bg-muted">
        {visible.map((bar) => (
          <div
            key={bar.label}
            title={bar.label}
            style={{ flex: `${bar.endAt - bar.startAt} 1 0` }}
            className={`min-w-1.5 rounded-sm ${bar.color}`}
          />
        ))}
      </div>
    </div>
  );
}
