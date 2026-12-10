/**
 * A level number. At max level it becomes the in-game style badge: a warm gold rounded
 * square with a light rim, a breathing glow and small heat flickers along its top edge.
 */
export function LevelBadge({ level, isMax }: { level: number; isMax: boolean }) {
  if (!isMax) {
    return (
      <span className="inline-flex min-w-9 items-center justify-center rounded-md border border-border bg-muted px-2 py-0.5 text-sm font-semibold tabular-nums">
        {level}
      </span>
    );
  }
  return (
    <span className="max-level" aria-label={`Level ${level}, max level`} title="Max level">
      <span aria-hidden className="max-level-licks">
        <i />
        <i />
        <i />
        <i />
        <i />
      </span>
      <span aria-hidden className="max-level-plate">
        {level}
      </span>
    </span>
  );
}
