export const DEFAULT_TIMEZONE = "Asia/Kolkata";

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    // No seconds field: Intl truncates (floors) to the minute, matching DATA_FORMAT.md.
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, f);
  }
  return f;
}

/** `Mon 14 Dec, 08:49` in the given IANA timezone. `epochSec` is UTC seconds. */
export function formatLocal(epochSec: number, timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = Object.fromEntries(
    formatterFor(timeZone)
      .formatToParts(new Date(epochSec * 1000))
      .map((p) => [p.type, p.value]),
  );
  return `${parts.weekday} ${parts.day} ${parts.month}, ${parts.hour}:${parts.minute}`;
}

/** `4d 18h`, `5h 12m`, `7m`. Floors; negative input counts as 0. */
export function formatDuration(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const d = Math.floor(s / 86_400);
  const h = Math.floor((s % 86_400) / 3_600);
  const m = Math.floor((s % 3_600) / 60);
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

/** `21.5M`, `210k`, `950`. One decimal at most. */
export function formatCompact(n: number): string {
  const units = [
    { size: 1e9, suffix: "B" },
    { size: 1e6, suffix: "M" },
    { size: 1e3, suffix: "k" },
  ];
  // 999_950 would round to "1000k", so promote at 99.995% of the unit.
  const unit = units.find((u) => Math.abs(n) >= u.size * 0.99995);
  if (!unit) return String(Math.round(n));
  return `${Number((n / unit.size).toFixed(1))}${unit.suffix}`;
}
