import { describe, expect, test } from "vitest";
import { builderCountSchema, overrideSchema, settingsSchema } from "../src/lib/schemas";

const id = "5f0c1f6e-8a53-4a6e-9a55-6a1d2b3c4d5e";
const settings = {
  timezone: "Asia/Kolkata",
  sleepStart: "23:00",
  sleepEnd: "07:00",
  wakeBufferMin: "15",
  warnHours: "24",
  quiet: false,
};

describe("settingsSchema", () => {
  test("accepts a window that crosses midnight", () => {
    expect(settingsSchema.parse(settings)).toMatchObject({ wakeBufferMin: 15, warnHours: 24 });
  });

  test.each([
    ["timezone", "Mars/Olympus"],
    ["sleepStart", "24:00"],
    ["wakeBufferMin", "241"],
    ["wakeBufferMin", ""],
    ["warnHours", "0"],
    ["warnHours", "73"],
    ["warnHours", "1.5"],
  ])("rejects %s = %j", (field, value) => {
    expect(settingsSchema.safeParse({ ...settings, [field]: value }).success).toBe(false);
  });

  test("never passes Telegram fields through", () => {
    const parsed = settingsSchema.parse({ ...settings, telegram_chat_id: 1 });
    expect(parsed).not.toHaveProperty("telegram_chat_id");
  });
});

describe("overrideSchema", () => {
  const input = { id, cost: "21500000", days: "1", hours: "2", minutes: "3" };

  test("converts to seconds", () => {
    expect(overrideSchema.parse(input)).toEqual({ id, cost: 21_500_000, durationSec: 93_780 });
  });

  test("rejects negative cost and zero duration", () => {
    expect(overrideSchema.safeParse({ ...input, cost: "-1" }).success).toBe(false);
    expect(
      overrideSchema.safeParse({ ...input, days: "0", hours: "0", minutes: "0" }).success,
    ).toBe(false);
  });
});

test("builder count stays in the database range", () => {
  expect(builderCountSchema.safeParse({ accountId: id, count: "6" }).success).toBe(true);
  expect(builderCountSchema.safeParse({ accountId: id, count: "21" }).success).toBe(false);
});
