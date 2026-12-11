import { describe, expect, test } from "vitest";
import { isInWindow, sleepInterval } from "../src/sleep";
import { parsedFixture } from "./fixture";

const at = (iso: string) => Date.parse(iso) / 1000;

describe("isInWindow", () => {
  const ist = { start: "00:30", end: "07:30", timeZone: "Asia/Kolkata" };
  const night = { start: "23:00", end: "07:00", timeZone: "Asia/Kolkata" };
  const london = { start: "00:30", end: "07:30", timeZone: "Europe/London" };

  test.each([
    ["start is inside", ist, "2026-12-08T00:30:00+05:30", true],
    ["end is outside", ist, "2026-12-08T07:30:00+05:30", false],
    ["before start", ist, "2026-12-08T00:29:59+05:30", false],
    ["seconds from the database", { ...ist, start: "00:30:00" }, "2026-12-08T00:30:00+05:30", true],
    ["crosses midnight, evening", night, "2026-12-07T23:30:00+05:30", true],
    ["crosses midnight, morning", night, "2026-12-08T06:59:00+05:30", true],
    ["crosses midnight, midday", night, "2026-12-08T12:00:00+05:30", false],
    ["DST zone in winter", london, "2026-12-08T07:00:00Z", true],
    ["DST zone in summer", london, "2027-06-08T07:00:00Z", false],
    ["empty window", { ...ist, end: "00:30" }, "2026-12-08T00:30:00+05:30", false],
  ])("%s", (_name, window, iso, expected) => {
    expect(isInWindow(at(iso), window)).toBe(expected);
  });

  test("flags the fixture's 23:39 finish only for a window that covers it", () => {
    // The 23:39 finish is the Multi-Gear Tower on the event (goblin) builder.
    const finish = parsedFixture().jobs.find((j) => j.laneKind === "goblin")!.finishAt;
    expect(isInWindow(finish, ist)).toBe(false);
    expect(isInWindow(finish, night)).toBe(true);
  });
});

test.each([
  [
    "Asia/Kolkata",
    "23:00:00",
    "07:00:00",
    "2026-12-08T00:00Z",
    "2026-12-07T17:30Z",
    "2026-12-08T01:30Z",
  ],
  [
    "America/New_York",
    "23:00",
    "02:30",
    "2026-03-08T06:30Z",
    "2026-03-08T04:00Z",
    "2026-03-08T07:00Z",
  ],
  [
    "America/New_York",
    "02:30",
    "08:00",
    "2026-03-08T07:30Z",
    "2026-03-08T07:00Z",
    "2026-03-08T12:00Z",
  ],
  [
    "America/New_York",
    "01:10",
    "01:50",
    "2026-11-01T06:30Z",
    "2026-11-01T05:10Z",
    "2026-11-01T06:50Z",
  ],
])("resolves %s %s–%s around %s", (timeZone, start, end, instant, a, b) => {
  expect(sleepInterval(at(instant), { timeZone, start, end })).toEqual({
    start: at(a),
    end: at(b),
  });
});
