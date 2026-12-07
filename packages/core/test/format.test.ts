import { describe, expect, test } from "vitest";
import { formatCompact, formatDuration, formatLocal } from "../src/format";

describe("formatLocal", () => {
  test("floors to the minute (23:39:58 shows as 23:39, never 23:40)", () => {
    // 1796632285 + 466713 = Sat 12 Dec 2026 23:39:58 IST
    expect(formatLocal(1796632285 + 466713, "Asia/Kolkata")).toBe("Sat 12 Dec, 23:39");
  });

  test("uses an explicit timezone, not the machine's", () => {
    const t = 1796632285 + 586065; // 03:19:10 UTC
    expect(formatLocal(t, "UTC")).toBe("Mon 14 Dec, 03:19");
    expect(formatLocal(t, "Asia/Kolkata")).toBe("Mon 14 Dec, 08:49");
    expect(formatLocal(t, "America/New_York")).toBe("Sun 13 Dec, 22:19");
  });

  test("defaults to Asia/Kolkata and uses 00 for midnight", () => {
    // 2026-12-07T18:30:00Z = Tue 8 Dec 00:00 IST
    expect(formatLocal(Date.UTC(2026, 11, 7, 18, 30) / 1000)).toBe("Tue 8 Dec, 00:00");
  });
});

describe("formatDuration", () => {
  test.each([
    [0, "0m"],
    [59, "0m"],
    [7 * 60 + 30, "7m"],
    [5 * 3600 + 12 * 60, "5h 12m"],
    [411369, "4d 18h"],
    [12 * 86400, "12d 0h"],
    [-10, "0m"],
  ])("%i s -> %s", (s, out) => {
    expect(formatDuration(s)).toBe(out);
  });
});

test.each([
  [950, "950"],
  [210_000, "210k"],
  [21_500_000, "21.5M"],
  [14_000_000, "14M"],
  [999_999, "1M"],
  [0, "0"],
])("formatCompact(%i) = %s", (n, text) => {
  expect(formatCompact(n)).toBe(text);
});
