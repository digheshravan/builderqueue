import { expect, test } from "vitest";
import type { ReminderPayload } from "@builderqueue/core";
import { accountLabel, renderReminder, type Reminder } from "../src/messages";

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

test("a completion held by quiet hours says when it finished", () => {
  const base = warning(null);
  const held: Reminder = {
    ...base,
    type: "free",
    payload: {
      ...(base.payload as object),
      currentItemId: 1000001,
      currentFromLevel: 16,
      finishAt: Date.parse("2026-12-10T02:14:00Z") / 1000,
      readyMessageAt: Date.parse("2026-12-10T07:45:00Z") / 1000,
    },
  };
  const { text } = renderReminder(held, "UTC", "[Main] ", "https://builderqueue.example");
  expect(text).toMatch(
    /^\[Main\] Builder 1 is free — .+ L17 finished at .+02:14, during your quiet hours\./,
  );
  const onTime = {
    ...held,
    payload: {
      ...(held.payload as object),
      readyMessageAt: Date.parse("2026-12-10T02:14:00Z") / 1000,
    },
  };
  expect(renderReminder(onTime, "UTC", "", "https://builderqueue.example").text).toMatch(
    /L17 is done\./,
  );
});

test("local site: no link button (Telegram rejects localhost), link goes in the text", () => {
  const r = {
    id: "00000000-0000-4000-8000-000000000001",
    account_id: "00000000-0000-4000-8000-000000000002",
    lane_id: "00000000-0000-4000-8000-000000000003",
    type: "helper",
    snooze_count: 0,
    payload: {
      kind: "helper",
      slot: 1,
      currentItemId: 93000000,
      finishAt: 0,
      readyMessageAt: 0,
      next: null,
      loot: null,
    },
  } as unknown as Parameters<typeof renderReminder>[0];
  const local = renderReminder(r, "UTC", "", "http://localhost:3000");
  expect(JSON.stringify(local.keyboard)).not.toContain("localhost");
  expect(local.text).toContain("Open: http://localhost:3000/dashboard?account=");
  const live = renderReminder(r, "UTC", "", "https://builderqueue.example");
  expect(JSON.stringify(live.keyboard)).toContain("https://builderqueue.example/dashboard");
  expect(live.text).not.toContain("Open:");
});

test("account labels show the tag once when the account has no name of its own", () => {
  expect(accountLabel("#LR829QJQP", "#LR829QJQP")).toBe("#LR829QJQP");
  expect(accountLabel("Main", "#LR829QJQP")).toBe("Main (#LR829QJQP)");
});
