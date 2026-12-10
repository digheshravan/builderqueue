/** A daily window in a user's timezone. `start`/`end` are `HH:MM` (seconds are ignored). */
export interface DailyWindow {
  start: string;
  end: string;
  timeZone: string;
}

const clocks = new Map<string, Intl.DateTimeFormat>();

function wallTime(epochSec: number, timeZone: string): number {
  let f = clocks.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    clocks.set(timeZone, f);
  }
  const parts = Object.fromEntries(
    f.formatToParts(new Date(epochSec * 1000)).map((p) => [p.type, p.value]),
  );
  return (
    Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!) / 1000
  );
}

function toMinutes(hhmm: string): number {
  const [h = "0", m = "0"] = hhmm.split(":");
  return Number(h) * 60 + Number(m);
}

/**
 * True when the local wall-clock time of `epochSec` is in [start, end). Windows may cross
 * midnight (23:00–07:00). An empty window (start == end) contains nothing.
 */
export function isInWindow(epochSec: number, window: DailyWindow): boolean {
  const t = (((wallTime(epochSec, window.timeZone) % 86400) + 86400) % 86400) / 60;
  const start = toMinutes(window.start);
  const end = toMinutes(window.end);
  return start <= end ? t >= start && t < end : t >= start || t < end;
}

// Treat local date/time fields as a UTC number for calendar arithmetic only.
function boundary(wall: number, zone: string, end: boolean): number {
  const before = wall - 172800;
  const after = wall + 172800;
  const first = wall - (wallTime(before, zone) - before);
  const second = wall - (wallTime(after, zone) - after);
  const matches = [first, second].filter((t) => wallTime(t, zone) === wall);
  if (matches.length) return end ? Math.max(...matches) : Math.min(...matches);

  // Nonexistent local minute. Find the clock jump between the two candidate instants.
  let lo = Math.min(first, second);
  let hi = Math.max(first, second);
  while (hi - lo > 60) {
    const mid = lo + Math.floor((hi - lo) / 120) * 60;
    if (wallTime(mid, zone) < wall) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function sleepInterval(at: number, window: DailyWindow) {
  if (!isInWindow(at, window)) return null;
  const local = wallTime(at, window.timeZone);
  const midnight = Math.floor(local / 86400) * 86400;
  let start = midnight + toMinutes(window.start) * 60;
  let end = midnight + toMinutes(window.end) * 60;
  if (start > local) start -= 86400;
  if (end <= local) end += 86400;
  return {
    start: boundary(start, window.timeZone, false),
    end: boundary(end, window.timeZone, true),
  };
}
