/** A daily window in a user's timezone. `start`/`end` are `HH:MM` (seconds are ignored). */
export interface DailyWindow {
  start: string;
  end: string;
  timeZone: string;
}

const clocks = new Map<string, Intl.DateTimeFormat>();

function minuteOfDay(epochSec: number, timeZone: string): number {
  let f = clocks.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    clocks.set(timeZone, f);
  }
  const parts = Object.fromEntries(
    f.formatToParts(new Date(epochSec * 1000)).map((p) => [p.type, p.value]),
  );
  return Number(parts.hour) * 60 + Number(parts.minute);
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
  const t = minuteOfDay(epochSec, window.timeZone);
  const start = toMinutes(window.start);
  const end = toMinutes(window.end);
  return start <= end ? t >= start && t < end : t >= start || t < end;
}
