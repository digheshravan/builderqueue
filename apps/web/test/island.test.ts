import { buildLanes, parseExport, staticData } from "@builderqueue/core";
import { expect, test } from "vitest";
import fixture from "../../../tests/fixtures/sample-export.json";
import { demoTime, islandStations, type IslandLane } from "../src/components/island/model";

test("the preview derives progress and availability from the actual fixture", () => {
  const parsed = parseExport(fixture);
  if (!parsed.ok) throw new Error("fixture must parse");
  const lanes: IslandLane[] = buildLanes(parsed.value, staticData).lanes.flatMap((lane) =>
    lane.kind === "helper"
      ? []
      : [
          {
            id: lane.key,
            kind: lane.kind,
            label: lane.label,
            job: lane.current?.name ?? null,
            finishAt: lane.current?.finishAt ?? null,
          },
        ],
  );
  const at = parsed.value.exportedAt;
  const initial = islandStations(lanes, at, demoTime(at, 0));
  const later = islandStations(lanes, at, demoTime(at, 5));
  expect(initial).toHaveLength(11);
  expect(initial.map((lane) => lane.id)).toEqual(later.map((lane) => lane.id));
  expect(new Set(initial.map(({ x, z }) => `${x},${z}`)).size).toBe(11);
  const pet = initial.find((lane) => lane.kind === "pet")!;
  expect(pet.ready).toBe(false);
  expect(pet.progress).toBeCloseTo(64800 / 78242);
  expect(later.find(({ id }) => id === pet.id)).toMatchObject({
    ready: true,
    progress: 1,
    remaining: "Free now",
  });
  expect(later[0].progress).toBeGreaterThan(initial[0].progress);
});

test("a saved lane uses its real finish time even without an export baseline", () => {
  const lane: IslandLane = {
    id: "saved",
    kind: "builder",
    label: "Builder 1",
    job: "Hero Hall",
    finishAt: 2000,
  };
  expect(islandStations([lane], null, 1940)[0]).toMatchObject({
    ready: false,
    progress: 0,
    remaining: "1m",
  });
  expect(islandStations([lane], 1800, 1900)[0]).toMatchObject({
    ready: false,
    progress: 0.5,
  });
  expect(islandStations([lane], null, 2000)[0]).toMatchObject({
    ready: true,
    progress: 1,
    remaining: "Free now",
  });
});
