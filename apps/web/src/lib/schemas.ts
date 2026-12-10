// Input validation for server actions. Bounds mirror the database checks.
import { z } from "zod";

const whole = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${label} must be a whole number.`)
    .transform(Number)
    .pipe(
      z
        .number()
        .min(min, `${label} must be at least ${min}.`)
        .max(max, `${label} must be at most ${max}.`),
    );

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a 24-hour time like 00:30.");

export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

export const settingsSchema = z.object({
  timezone: z.string().trim().max(64).refine(isTimeZone, "Unknown timezone."),
  sleepStart: time,
  sleepEnd: time,
  wakeBufferMin: whole(0, 240, "Wake buffer"),
  warnHours: whole(1, 72, "Warn hours"),
  quiet: z.boolean(),
  warnKinds: z.array(z.enum(["lab", "pet", "bb_builder", "bb_lab"])).default([]),
});

export const builderCountSchema = z.object({
  accountId: z.uuid(),
  count: whole(1, 20, "Builder count"),
});

export const addSchema = z.object({
  accountId: z.uuid(),
  laneId: z.uuid(),
  base: z.enum(["home", "builder"]).optional(),
  itemId: whole(1, 2_000_000_000, "Item"),
  targetLevel: whole(1, 1000, "Level"),
});

export const reorderSchema = z.object({
  laneId: z.uuid(),
  ids: z.array(z.uuid()).min(1).max(3),
});

export const removeSchema = z.object({ id: z.uuid() });

export const overrideSchema = z
  .object({
    id: z.uuid(),
    cost: whole(0, 1_000_000_000_000, "Cost"),
    days: whole(0, 90, "Days"),
    hours: whole(0, 23, "Hours"),
    minutes: whole(0, 59, "Minutes"),
  })
  .transform(({ id, cost, days, hours, minutes }) => ({
    id,
    cost,
    durationSec: days * 86_400 + hours * 3_600 + minutes * 60,
  }))
  .refine((v) => v.durationSec > 0, "Duration can't be zero.");
