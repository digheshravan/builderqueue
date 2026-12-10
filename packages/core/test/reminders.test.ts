import { describe, expect, test } from "vitest";
import {
  laneJobKey,
  planReminders,
  type ReminderLane,
  type ReminderSettings,
} from "../src/reminders";
import { parsedFixture } from "./fixture";

const at = (s: string) => Date.parse(s) / 1000;
const job = parsedFixture().jobs.find((j) => j.laneKind === "builder")!;
const finish = at("2026-12-08T03:10+05:30");
const before = finish - 2 * 86400;
const lane: ReminderLane = {
  kind: "builder",
  slot: 1,
  currentItemId: job.itemId,
  currentFromLevel: job.fromLevel,
  finishAt: finish,
  queue: [],
};
const settings: ReminderSettings = {
  sleep: { timeZone: "Asia/Kolkata", start: "23:00:00", end: "07:00:00" },
  wakeBufferMin: 15,
  warnHours: 24,
  warnKinds: [],
};

describe("planReminders", () => {
  test("a muted upgrade gets no reminders; the next upgrade on the lane does", () => {
    const mutedJob = laneJobKey(lane);
    expect(mutedJob).toBe(`${job.itemId}/${job.fromLevel}/${finish}`);
    expect(planReminders({ ...lane, mutedJob }, settings, before)).toEqual([]);
    const next = { ...lane, currentFromLevel: job.fromLevel + 1, finishAt: finish + 86400 };
    expect(planReminders({ ...next, mutedJob }, settings, before).length).toBeGreaterThan(0);
  });

  test("the payload names the finished upgrade's level", () => {
    expect(planReminders(lane, settings, before)[0]!.payload.currentFromLevel).toBe(job.fromLevel);
    expect(laneJobKey({ ...lane, finishAt: null })).toBeNull();
  });

  test.each([
    ["free", finish, at("2026-12-08T07:15+05:30")],
    ["warn", finish - 86400, at("2026-12-06T22:30+05:30")],
    ["sleep_heads_up", finish, at("2026-12-07T22:45+05:30")],
  ])("keeps due and delivery separate for %s", (type, dueAt, sendAt) => {
    expect(planReminders(lane, settings, before).find((d) => d.type === type)).toMatchObject({
      dueAt,
      sendAt,
      payload: { next: null },
    });
  });

  test.each(["lab", "pet", "bb_builder"] as const)("%s warnings are opt-in", (kind) => {
    expect(planReminders({ ...lane, kind }, settings, before).map((d) => d.type)).toEqual([
      "free",
      "sleep_heads_up",
    ]);
    expect(
      planReminders({ ...lane, kind }, { ...settings, warnKinds: [kind] }, before).some(
        (d) => d.type === "warn",
      ),
    ).toBe(true);
  });

  test("helper with a cooldown follows the wake schedule and has no warning", () => {
    expect(planReminders({ ...lane, kind: "helper" }, settings, before).map((d) => d.type)).toEqual(
      ["helper", "sleep_heads_up"],
    );
    expect(planReminders({ ...lane, kind: "helper", finishAt: null }, settings, before)).toEqual(
      [],
    );
  });

  test("late planning omits a missed heads-up and clamps a future finish's warning", () => {
    expect(planReminders(lane, settings, finish - 1).map((d) => [d.type, d.sendAt])).toEqual([
      ["free", at("2026-12-08T07:15+05:30")],
      ["warn", finish - 1],
    ]);
    expect(planReminders(lane, settings, finish + 1)).toMatchObject([
      { type: "free", existingOnly: true },
    ]);
    expect(planReminders(lane, settings, finish)).toMatchObject([
      { type: "free", existingOnly: false },
    ]);
  });

  test("uses the fixture finish and only the first queued upgrade", () => {
    const item = {
      id: "next",
      itemId: job.itemId,
      targetLevel: job.fromLevel + 1,
      cost: 3,
      durationSec: 60,
      resource: "gold" as const,
    };
    const rows = planReminders(
      { ...lane, queue: [item, { ...item, id: "later" }], finishAt: job.finishAt },
      { ...settings, sleep: { ...settings.sleep, end: settings.sleep.start } },
      parsedFixture().exportedAt,
    );
    expect(rows.map((d) => d.type)).toEqual(["free", "warn"]);
    expect(rows[0]).toMatchObject({
      dueAt: job.finishAt,
      sendAt: job.finishAt,
      queueItemId: "next",
      payload: { next: item },
    });
  });
});
