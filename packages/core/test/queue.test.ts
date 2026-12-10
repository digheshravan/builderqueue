import { describe, expect, test } from "vitest";
import { allQueueOptions, awakeAlternatives, queueOptions, staleQueueIds } from "../src/queue";
import { isInWindow } from "../src/sleep";
import { GATE_BUILDING_IDS, staticData } from "../src/staticData";
import { parsedFixture } from "./fixture";

const parsed = parsedFixture();

describe("gate buildings", () => {
  test("IDs resolve to the expected static names", () => {
    const names = Object.fromEntries(
      Object.entries(GATE_BUILDING_IDS).map(([k, id]) => [k, staticData.nameOf(id).name]),
    );
    expect(names).toEqual({
      laboratory: "Laboratory",
      pet_house: "Pet House",
      blacksmith: "Blacksmith",
      hero_hall: "Hero Hall",
    });
  });

  test("no option needs a gate level above the export's", () => {
    const levels = new Map(parsed.instances.map((i) => [i.itemId, i.level ?? 0]));
    for (const { instance, next } of staticData.upgradeable(parsed)) {
      if (instance.village !== "home" || !next.requires) continue;
      expect(levels.get(GATE_BUILDING_IDS[next.requires.building])).toBeGreaterThanOrEqual(
        next.requires.level,
      );
    }
  });

  test("Builder Base items don't depend on the home Laboratory", () => {
    const builderBase = (p: typeof parsed) =>
      staticData.upgradeable(p).filter((o) => o.instance.village === "builder").length;
    const without = {
      ...parsed,
      instances: parsed.instances.filter((i) => i.itemId !== GATE_BUILDING_IDS.laboratory),
    };
    expect(builderBase(without)).toBe(builderBase(parsed));
  });

  test.each(["lab", "pet"] as const)("without its gate building, %s offers nothing", (kind) => {
    const id = kind === "lab" ? GATE_BUILDING_IDS.laboratory : GATE_BUILDING_IDS.pet_house;
    const without = { ...parsed, instances: parsed.instances.filter((i) => i.itemId !== id) };
    expect(queueOptions(parsed, staticData, kind, []).length).toBeGreaterThan(0);
    expect(queueOptions(without, staticData, kind, [])).toEqual([]);
  });
});

describe("queueOptions", () => {
  const builder = queueOptions(parsed, staticData, "builder", []);

  test("lists each lane kind's own items, shortest first", () => {
    const durations = builder.map((o) => o.durationSec);
    expect(durations).toEqual([...durations].sort((a, b) => a - b));
    for (const kind of ["builder", "lab", "pet", "bb_builder", "bb_lab"] as const) {
      for (const o of queueOptions(parsed, staticData, kind, [])) {
        const category = staticData.lookup(o.itemId)!.category;
        if (kind === "lab") expect(["troops", "spells"]).toContain(category);
        if (kind === "pet") expect(category).toBe("pets");
        if (kind === "builder") expect(["buildings", "traps", "heroes"]).toContain(category);
        if (kind === "bb_lab") expect(category).toBe("troops");
      }
    }
  });

  test("copies are separate and an item can't be queued more often than it exists", () => {
    const multi = builder.find((o) => o.copies > 1)!;
    const ref = { itemId: multi.itemId, targetLevel: multi.targetLevel };
    const one = queueOptions(parsed, staticData, "builder", [ref]);
    expect(
      one.find((o) => o.itemId === ref.itemId && o.targetLevel === ref.targetLevel),
    ).toMatchObject({ available: multi.copies - 1 });
    const all = Array.from({ length: multi.copies }, () => ref);
    expect(
      queueOptions(parsed, staticData, "builder", all).some(
        (o) => o.itemId === ref.itemId && o.targetLevel === ref.targetLevel,
      ),
    ).toBe(false);
    expect(
      allQueueOptions(parsed, staticData, "builder", all).find(
        (o) => o.itemId === ref.itemId && o.targetLevel === ref.targetLevel,
      ),
    ).toMatchObject({ available: 0, copies: multi.copies });
  });

  test("staleQueueIds flags what the export can't satisfy", () => {
    const o = builder[0]!;
    const ref = { itemId: o.itemId, targetLevel: o.targetLevel };
    const queued = Array.from({ length: o.copies + 1 }, (_, i) => ({ ...ref, id: `q${i}` }));
    expect([...staleQueueIds(parsed, queued)]).toEqual([`q${o.copies}`]);
  });
});

test("awakeAlternatives suggests the closest durations that finish while awake", () => {
  const options = queueOptions(parsed, staticData, "builder", []);
  const sleep = { start: "00:30", end: "07:30", timeZone: "Asia/Kolkata" };
  const start = parsed.exportedAt;
  const asleep = options.find((o) => isInWindow(start + o.durationSec, sleep))!;
  const alternatives = awakeAlternatives(options, asleep, start, sleep);
  expect(alternatives).toHaveLength(2);
  const gaps = alternatives.map((o) => Math.abs(o.durationSec - asleep.durationSec));
  expect(gaps[0]!).toBeLessThanOrEqual(gaps[1]!);
  for (const o of alternatives) expect(isInWindow(start + o.durationSec, sleep)).toBe(false);
});
