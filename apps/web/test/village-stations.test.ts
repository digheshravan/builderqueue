import { parseExport, type Village } from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { describe, expect, test } from "vitest";
import fixture from "../../../tests/fixtures/sample-export.json";
import { villageStations } from "../src/app/dashboard/station-model";
import { upgradeArtwork } from "../src/app/dashboard/upgrade-art";

const sample = parseExport(fixture);
if (!sample.ok) throw new Error("The village export fixture must parse");
const parsed = sample.value;
const now = parsed.exportedAt;

function lane(slot: number, overrides: Partial<StoredPlanLane> = {}): StoredPlanLane {
  return {
    id: `lane-${slot}`,
    kind: "builder",
    slot,
    currentFromLevel: null,
    currentItemId: null,
    finishAt: null,
    queue: [],
    ...overrides,
  };
}

test.each<{
  village: Village;
  itemId: number;
  level: number;
  path: RegExp | null;
  kind?: string;
}>([
  {
    village: "home",
    itemId: 1000071,
    level: 13,
    path: /hero_hall\/level_13\.webp$/,
    kind: "level",
  },
  { village: "home", itemId: 1000012, level: 16, path: /ChJ3kpsyThVH3ZzNP86d/, kind: "level" },
  { village: "home", itemId: 1000012, level: 17, path: /oJp4KmqrgmXWh2QXW8Xi/, kind: "level" },
  { village: "builder", itemId: 1000044, level: 5, path: /builder-base\/cannon/, kind: "level" },
  { village: "home", itemId: 1000008, level: 5, path: /home-village\/cannon/, kind: "level" },
  { village: "home", itemId: 1000070, level: 2, path: /nQH4Rxxq633tHr4Nzrr5/, kind: "shared" },
  {
    village: "home",
    itemId: 28000000,
    level: 13,
    path: /barbarian_king\/portrait/,
    kind: "portrait",
  },
  { village: "home", itemId: 1000044, level: 5, path: null },
  { village: "home", itemId: 1000071, level: 14, path: null },
  { village: "home", itemId: 99999, level: 1, path: null },
])("resolves $village item $itemId at level $level", ({ village, itemId, level, path, kind }) => {
  const art = upgradeArtwork(village, itemId, level);
  if (!path) {
    expect(art).toBeNull();
    return;
  }
  expect(art).toMatchObject({ kind, src: expect.stringMatching(path) });
});

describe("village stations", () => {
  test("shows the imported target and both queued levels using the saved lane", () => {
    const heroHall = parsed.jobs.find((job) => job.itemId === 1000071)!;
    const air = {
      id: "air",
      itemId: 1000012,
      targetLevel: 17,
      durationSec: 86400,
      cost: 28500000,
      resource: "gold",
    } as const;
    const [station, idle] = villageStations({
      village: "home",
      parsed,
      loot: null,
      stale: new Set(),
      now,
      lanes: [
        lane(1, {
          currentItemId: heroHall.itemId,
          currentFromLevel: heroHall.fromLevel,
          finishAt: heroHall.finishAt,
          queue: [air],
        }),
        lane(2),
      ],
    });
    expect(station?.current).toMatchObject({
      name: "Hero Hall",
      from: 12,
      to: 13,
      finishAt: heroHall.finishAt,
    });
    expect(station?.current?.targetArt?.src).toMatch(/hero_hall\/level_13/);
    expect(station?.next).toMatchObject({
      id: "air",
      from: 16,
      to: 17,
      startAt: heroHall.finishAt,
      balance: null,
      fromArt: { src: expect.stringContaining("ChJ3kpsyThVH3ZzNP86d") },
      targetArt: { src: expect.stringContaining("oJp4KmqrgmXWh2QXW8Xi") },
    });
    expect(idle).toMatchObject({ current: null, next: null });
  });

  test("updates station artwork after a fresh export and keeps unknown extra jobs in the queue", () => {
    const lanes = Array.from({ length: 7 }, (_, index) => lane(index + 1));
    const getStations = (data: typeof parsed) =>
      villageStations({ village: "home", parsed: data, lanes, loot: null, stale: new Set(), now });
    const before = getStations(parsed);
    const updated = parseExport({
      ...fixture,
      timestamp: fixture.timestamp + 3600,
      buildings: fixture.buildings.map((building) =>
        building.data === 1000015 ? { ...building, lvl: 9 } : building,
      ),
    });
    if (!updated.ok) throw new Error("The updated village export must parse");
    const after = getStations(updated.value);
    expect(before[0]).toMatchObject({ name: "Builder 1", building: "Builder’s Hut", level: 8 });
    expect(after[0]).toMatchObject({
      name: "Builder 1",
      level: 9,
      art: { src: expect.stringContaining("7isdxaTEw9vLtpDc7WHa") },
    });
    expect(after[5]).toMatchObject({ name: "Builder 6", building: "B.O.B.’s Hut", level: 1 });
    expect(after.some((station) => station.laneId === "lane-7")).toBe(false);
    expect(lanes).toHaveLength(7);
  });

  test("does not assign one of several hut levels to a saved lane", () => {
    const mixed = {
      ...parsed,
      instances: parsed.instances.map((item) =>
        item.itemId === 1000015 && item.index === 0 ? { ...item, level: 9 } : item,
      ),
    };
    const [station] = villageStations({
      village: "home",
      parsed: mixed,
      lanes: [lane(1)],
      loot: null,
      stale: new Set(),
      now,
    });
    expect(station).toMatchObject({
      name: "Builder 1",
      level: null,
      mixedLevels: true,
      art: null,
    });
  });
});

test.each([
  { id: 4000132, level: 5, path: "/troops/thrower/portrait.webp" },
  { id: 73000011, level: 13, path: "/pets/angry_jelly/portrait.webp" },
  { id: 90000001, level: 9, path: "/equipment/rage_vial.webp" },
])("shows shared research or equipment art for item $id", ({ id, level, path }) => {
  expect(upgradeArtwork("home", id, level)).toEqual({
    kind: "portrait",
    src: `https://assets.clashk.ing${path}`,
  });
});
