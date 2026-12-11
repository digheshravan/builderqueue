import { z } from "zod";
import { lootResources, type LootEstimate } from "./forecast";
import { scheduleLane, type PlanLane, type PlannedItem } from "./schedule";
import { sleepInterval, type DailyWindow } from "./sleep";
import type { LaneKind } from "./types";

export interface ReminderItem extends PlannedItem {
  itemId: number;
  targetLevel: number;
}

export interface ReminderLane extends PlanLane<ReminderItem> {
  currentItemId: number | null;
  currentFromLevel: number | null;
  /** Job key the user muted (see laneJobKey); no reminders while it matches. */
  mutedJob?: string | null;
}

/** Identifies the running upgrade on a lane; changes when a new upgrade starts. */
export function laneJobKey(
  lane: Pick<ReminderLane, "currentItemId" | "currentFromLevel" | "finishAt">,
): string | null {
  if (lane.finishAt === null) return null;
  return [lane.currentItemId, lane.currentFromLevel, lane.finishAt].join("/");
}

export interface ReminderSettings {
  sleep: DailyWindow;
  wakeBufferMin: number;
  warnHours: number;
  warnKinds: readonly LaneKind[];
}

const resourceSchema = z.enum([
  ...lootResources,
  "builder_gold",
  "builder_elixir",
  "gems",
  "ore",
  "unknown",
]);
export const reminderPayloadSchema = z.object({
  kind: z.enum(["builder", "goblin", "lab", "pet", "bb_builder", "bb_lab", "helper"]),
  slot: z.number().int().positive(),
  currentItemId: z.number().int().nullable(),
  currentFromLevel: z.number().int().nullable().default(null),
  finishAt: z.number(),
  readyMessageAt: z.number(),
  next: z
    .object({
      id: z.string(),
      itemId: z.number().int(),
      targetLevel: z.number().int(),
      durationSec: z.number().nonnegative(),
      cost: z.number().nonnegative(),
      resource: resourceSchema,
    })
    .nullable(),
  loot: z
    .object({
      resource: z.enum(lootResources),
      cost: z.number().nonnegative(),
      projected: z.number().nonnegative(),
      status: z.enum(["green", "amber", "red"]),
      shortfall: z.number().nonnegative(),
      neededRatePerDay: z.number().nonnegative().nullable(),
      lootUpdatedAt: z.number(),
      exceedsCapacity: z.boolean(),
    })
    .nullable()
    .default(null),
});

export type ReminderPayload = z.infer<typeof reminderPayloadSchema>;

export interface ReminderDraft {
  type: "warn" | "free" | "sleep_heads_up" | "helper";
  occurrence: string;
  dueAt: number;
  sendAt: number;
  existingOnly: boolean;
  queueItemId: string | null;
  payload: ReminderPayload;
}

/** Build delivery candidates for the confirmed job. An elapsed job can retain an
 * outstanding ready message, but importing an old export must not create one. */
export function planReminders(
  lane: ReminderLane,
  settings: ReminderSettings,
  now: number,
  lootForecast?: { updatedAt: number; estimates: ReadonlyMap<string, LootEstimate> },
): ReminderDraft[] {
  if (lane.finishAt === null) return [];
  // The event builder is shown for information only: no reminders.
  if (lane.kind === "goblin") return [];
  if (lane.mutedJob && lane.mutedJob === laneJobKey(lane)) return [];
  const schedule = scheduleLane(lane, now);
  const finish = schedule.idle ? lane.finishAt : schedule.freeAt;
  const next = schedule.segments[0]?.item ?? null;
  const sleep = sleepInterval(finish, settings.sleep);
  const readyMessageAt = sleep ? sleep.end + settings.wakeBufferMin * 60 : finish;
  const occurrence = [lane.currentItemId, lane.currentFromLevel, finish].join("/");
  const payload = {
    kind: lane.kind,
    slot: lane.slot,
    currentItemId: lane.currentItemId,
    currentFromLevel: lane.currentFromLevel,
    finishAt: finish,
    readyMessageAt,
    next,
  };
  const drafts: ReminderDraft[] = [];
  const estimate = next && lootForecast?.estimates.get(next.id);
  const loot: ReminderPayload["loot"] =
    estimate &&
    lootForecast &&
    next &&
    next.resource !== "builder_gold" &&
    next.resource !== "builder_elixir" &&
    next.resource !== "gems" &&
    next.resource !== "ore" &&
    next.resource !== "unknown"
      ? {
          resource: next.resource,
          cost: next.cost,
          projected: estimate.projected,
          status: estimate.status,
          shortfall: estimate.shortfall,
          neededRatePerDay: estimate.neededRate,
          lootUpdatedAt: lootForecast.updatedAt,
          exceedsCapacity: estimate.exceedsCapacity,
        }
      : null;
  function add(type: ReminderDraft["type"], dueAt: number, sendAt: number, existingOnly = false) {
    drafts.push({
      type,
      occurrence,
      dueAt,
      sendAt,
      existingOnly,
      payload: { ...payload, loot: type === "warn" ? loot : null },
      queueItemId: next?.id ?? null,
    });
  }
  add(lane.kind === "helper" ? "helper" : "free", finish, readyMessageAt, finish < now);
  if (sleep && sleep.start - 900 >= now) add("sleep_heads_up", finish, sleep.start - 900);
  if (
    finish > now &&
    (lane.kind === "builder" || (lane.kind !== "helper" && settings.warnKinds.includes(lane.kind)))
  ) {
    const due = finish - settings.warnHours * 3600;
    const night = sleepInterval(due, settings.sleep);
    add("warn", due, Math.max(now, night ? night.start - 1800 : due));
  }
  return drafts;
}
