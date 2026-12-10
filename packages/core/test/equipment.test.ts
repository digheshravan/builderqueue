import { expect, test } from "vitest";
import fixture from "../../../tests/fixtures/sample-export.json";
import catalog from "../data/equipment.json";
import { equipmentPlan, oreCapacity, parseExport } from "../src";

function village(th = 19, blacksmith = 10) {
  const result = parseExport({
    ...fixture,
    buildings: fixture.buildings.map((building) =>
      building.data === 1000001
        ? { ...building, lvl: th }
        : building.data === 1000070
          ? { ...building, lvl: blacksmith }
          : building,
    ),
  });
  if (!result.ok) throw new Error("Invalid test village");
  return result.value;
}

test("equipment picker shows only owned equipment with levels available under both gates", () => {
  const unlocked = equipmentPlan(village());
  const rage = unlocked.options.find(({ id }) => id === 90000001);
  expect(rage?.current).toBe(8);
  expect(rage?.targets[0]).toEqual({ level: 9, cost: { shiny: 1800, glowy: 200, starry: 0 } });
  expect(rage?.targets[1]).toEqual({ level: 10, cost: { shiny: 3700, glowy: 200, starry: 0 } });
  expect(unlocked.options.some(({ id }) => id === 90000000)).toBe(false);
  // Shrinks when a data sync adds their ore costs; must never grow.
  expect([90000062, 90000063]).toEqual(expect.arrayContaining(unlocked.unsupported));

  for (const parsed of [village(19, 1), village(8, 10)]) {
    expect(
      equipmentPlan(parsed)
        .options.find(({ id }) => id === 90000001)
        ?.targets.map(({ level }) => level),
    ).toEqual([9]);
  }
  expect(equipmentPlan(null).options).toEqual([]);
});

test("preserves exact three-ore prices and only reports verified caps", () => {
  const epic = equipmentPlan(village()).options.find(({ id }) => id === 90000061);
  expect(epic?.targets.find(({ level }) => level === 15)?.cost).toEqual({
    shiny: 2400,
    glowy: 600,
    starry: 30,
  });
  expect(oreCapacity(10)).toEqual({ shiny: 50000, glowy: 5000, starry: 1000 });
  expect(oreCapacity(11)).toBeNull();

  const axe = catalog.items.find(({ name }) => name === "Blizzard Axe")!;
  const total = [0, 0, 0];
  for (const [, shiny, glowy, starry] of catalog.tables[axe.table]!) {
    total[0]! += shiny!;
    total[1]! += glowy!;
    total[2]! += starry!;
  }
  expect(total).toEqual([79760, 5100, 705]);
  expect(axe.id).toBeNull();
});

test("fulfilled priorities disappear from the active view and reappear with a restored export", () => {
  const saved = [
    { id: 90000001, target: 10 },
    { id: 90000061, target: 15 },
  ];
  const before = village();
  const after = {
    ...before,
    instances: before.instances.map((item) =>
      item.itemId === 90000001 ? { ...item, level: 10 } : item,
    ),
  };
  expect(equipmentPlan(after, saved).queue.map(({ id }) => id)).toEqual([90000061]);
  expect(equipmentPlan(before, saved).queue.map(({ id }) => id)).toEqual([90000001, 90000061]);
  expect(equipmentPlan(village(8, 1), saved).queue[0]).toMatchObject({ goal: null, target: 10 });
});
