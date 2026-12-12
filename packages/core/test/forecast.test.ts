import { expect, test } from "vitest";
import { forecast, parseLootAmount } from "../src/forecast";
import { parsedFixture } from "./fixture";

const now = parsedFixture().exportedAt;
const item = { id: "a", resource: "gold" as const, cost: 100, durationSec: 60 };
const lane = { kind: "builder" as const, slot: 1, finishAt: now + 86400, queue: [item] };
const balance = { amount: 90, rate: 10, capacity: null };
const snapshot = {
  updatedAt: now,
  balances: { gold: balance, elixir: balance, dark_elixir: balance },
};

test("simultaneous starts spend the same account balance in slot order", () => {
  const next = { ...lane, slot: 2, queue: [{ ...item, id: "b" }] };
  expect([...forecast([next, lane], snapshot, now)]).toEqual([
    [
      "a",
      { projected: 100, shortfall: 0, neededRate: null, status: "green", exceedsCapacity: false },
    ],
    ["b", { projected: 0, shortfall: 100, neededRate: 110, status: "red", exceedsCapacity: false }],
  ]);
});

test.each([
  [null, 90, "amber"],
  [50, 50, "red"],
] as const)("applies capacity %s", (capacity, projected, status) => {
  const loot = { ...snapshot, balances: { ...snapshot.balances, gold: { ...balance, capacity } } };
  expect(forecast([{ ...lane, finishAt: now }], loot, now).get("a")).toMatchObject({
    projected,
    status,
    neededRate: null,
    exceedsCapacity: capacity !== null,
  });
});
test("returns no estimate for an unsupported currency or a missing snapshot", () => {
  expect(forecast([lane], null, now).size).toBe(0);
  expect(
    forecast([{ ...lane, queue: [{ ...item, resource: "builder_gold" }] }], snapshot, now).size,
  ).toBe(0);
});
test.each([
  ["14.2M", 14200000],
  ["210k", 210000],
  ["0", 0],
  ["1e3", null],
  ["1.5", null],
  ["-1k", null],
  ["2T", null],
])("parses %s", (input, expected) => {
  expect(parseLootAmount(input)).toBe(expected);
});

test.each([
  [0, 20, 60, null],
  [43200, 70, 10, 120],
  [86400, 100, 0, null],
] as const)(
  "discards overflow before a second purchase %i seconds later",
  (gap, projected, shortfall, neededRate) => {
    const gold = { amount: 100, capacity: 100, rate: 100 };
    const loot = { ...snapshot, balances: { ...snapshot.balances, gold } };
    const first = { ...lane, queue: [{ ...item, cost: 80 }] };
    const second = {
      ...lane,
      slot: 2,
      finishAt: lane.finishAt + gap,
      queue: [{ ...item, id: "b", cost: 80 }],
    };
    expect(forecast([second, first], loot, now).get("b")).toMatchObject({
      projected,
      shortfall,
      neededRate,
    });
  },
);
