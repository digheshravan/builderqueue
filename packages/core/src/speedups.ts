/** A stretch of time when an upgrade runs `factor` times faster. Seconds from now. */
export interface BoostWindow {
  start: number;
  end: number;
  factor: number;
}

export const HELPER_CYCLE_SEC = 86_400;
export const HELPER_SHIFT_SEC = 3_600;
export const MAX_POTIONS = 5;

export type PotionKind = "builder" | "research" | "pet";

/** Builder Potion: builders 10× for 1 hour. Research and Pet Potions: 24× for 1 hour. */
export const POTIONS: Record<PotionKind, { factor: number; durationSec: number }> = {
  builder: { factor: 10, durationSec: 3_600 },
  research: { factor: 24, durationSec: 3_600 },
  pet: { factor: 24, durationSec: 3_600 },
};

/**
 * Real seconds until `workSec` of normal-speed work is done under the given windows.
 * Overlapping windows don't stack: the fastest one applies.
 */
export function boostedDuration(workSec: number, windows: readonly BoostWindow[]): number {
  if (workSec <= 0) return 0;
  const points = [...new Set(windows.flatMap((w) => [w.start, w.end]).filter((t) => t > 0))].sort(
    (a, b) => a - b,
  );
  let t = 0;
  let left = workSec;
  for (const next of [...points, Infinity]) {
    if (next <= t) continue;
    const factor = Math.max(
      1,
      ...windows.filter((w) => w.start <= t && w.end > t).map((w) => w.factor),
    );
    const span = next - t;
    if (left <= span * factor) return t + left / factor;
    left -= span * factor;
    t = next;
  }
  return t;
}

export interface SpeedupResult {
  /** Real seconds from now until done. */
  finishInSec: number;
  savedSec: number;
}

export interface HelperInput {
  level: number;
  /** Seconds from now until the helper can next help (0 when ready). */
  firstAtSec: number;
  /** Seconds left in a shift already running on this upgrade. */
  activeUntilSec?: number;
}

/**
 * A helper works 1 hour at (level + 1)× speed, so each shift takes `level` hours off,
 * then helps again every 24 hours until the upgrade ends.
 */
export function helperPrediction(
  remainingSec: number,
  helper: HelperInput,
): SpeedupResult & { sessions: number } {
  if (remainingSec <= 0 || helper.level <= 0)
    return { finishInSec: Math.max(0, remainingSec), savedSec: 0, sessions: 0 };
  const factor = helper.level + 1;
  const windows: BoostWindow[] = [];
  if (helper.activeUntilSec && helper.activeUntilSec > 0) {
    windows.push({ start: 0, end: helper.activeUntilSec, factor });
  }
  const first = Math.max(0, helper.firstAtSec, helper.activeUntilSec ?? 0);
  for (let start = first; start < remainingSec; start += HELPER_CYCLE_SEC) {
    windows.push({ start, end: start + HELPER_SHIFT_SEC, factor });
  }
  const finishInSec = boostedDuration(remainingSec, windows);
  return {
    finishInSec,
    savedSec: remainingSec - finishInSec,
    sessions: windows.filter((w) => w.start < finishInSec).length,
  };
}

/** Potions drunk back to back from now. A potion that starts after the upgrade ends is wasted. */
export function potionPrediction(
  remainingSec: number,
  kind: PotionKind,
  count: number,
): SpeedupResult & { used: number; wasted: number } {
  const n = Math.max(0, Math.min(MAX_POTIONS, Math.floor(count)));
  const { factor, durationSec } = POTIONS[kind];
  if (remainingSec <= 0) return { finishInSec: 0, savedSec: 0, used: 0, wasted: n };
  const finishInSec = boostedDuration(
    remainingSec,
    n > 0 ? [{ start: 0, end: n * durationSec, factor }] : [],
  );
  const used = Math.min(n, Math.ceil(finishInSec / durationSec));
  return { finishInSec, savedSec: remainingSec - finishInSec, used, wasted: n - used };
}
