import { expect, test } from "vitest";
import type { ReminderPayload } from "@builderqueue/core";
import { renderReminder, type Reminder } from "../src/messages";

const estimate = {
  resource: "gold" as const,
  cost: 100,
  projected: 120,
  status: "green" as const,
  shortfall: 0,
  neededRatePerDay: null,
  lootUpdatedAt: 1796670000,
  exceedsCapacity: false,
};

function warning(loot: ReminderPayload["loot"]): Reminder {
  return {
    id: "reminder",
    account_id: "account",
    lane_id: "lane",
    queue_item_id: null,
    type: "warn",
    status: "pending",
    occurrence: null,
    due_at: "",
    send_at: "",
    sent_at: null,
    telegram_message_id: null,
    snooze_count: 0,
    attempts: 0,
    claim_token: null,
    lease_until: null,
    retry_at: null,
    payload: {
      kind: "builder",
      slot: 1,
      currentItemId: null,
      finishAt: 1796760000,
      readyMessageAt: 1796760000,
      next: null,
      loot,
    },
  };
}

test.each([
  [estimate, "Forecast 120 gold · enough loot"],
  [
    { ...estimate, status: "red" as const, projected: 20, shortfall: 80, neededRatePerDay: 40 },
    "Forecast 20 gold · short 80 · farm ~40/day",
  ],
  [null, "Loot not set. Update with /loot or on the site"],
] as const)("renders the saved warning forecast", (loot, expected) => {
  expect(renderReminder(warning(loot), "UTC", "", "https://builderqueue.example").text).toContain(
    expected,
  );
});
