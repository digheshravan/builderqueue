import { describe, expect, test } from "vitest";
import { formatLocal } from "../src/format";
import { buildLanes, builderBaseBuilders, secondsLeft } from "../src/lanes";
import { staticData } from "../src/staticData";
import { parsedFixture } from "./fixture";

const EXPORT_TS = 1796632285;
const ist = (t: number) => formatLocal(t, "Asia/Kolkata");

describe("buildLanes on the sample fixture (PRD F1 acceptance)", () => {
  const parsed = parsedFixture();
  const { lanes, warnings } = buildLanes(parsed, staticData);
  const of = (kind: string) => lanes.filter((l) => l.kind === kind);

  test("6 busy main builders numbered by finish time", () => {
    const builders = of("builder");
    expect(builders.map((l) => l.label)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Builder ${n}`));
    expect(builders.map((l) => l.current && ist(l.current.finishAt))).toEqual([
      "Sat 12 Dec, 08:17",
      "Mon 14 Dec, 08:49",
      "Tue 15 Dec, 18:37",
      "Wed 16 Dec, 12:54",
      "Fri 18 Dec, 13:57",
      "Sat 19 Dec, 18:20",
    ]);
    expect(builders.map((l) => l.current?.name)).toEqual([
      "Hero Hall",
      "Elixir Storage",
      "Spiky Tower",
      "Firecracker Tower",
      "Elixir Storage",
      "Firecracker Tower",
    ]);
    expect(builders.some((l) => l.current?.flags.extra)).toBe(false);
    expect(builders[0]!.current!.flags.helperRecurrent).toBe(true);
  });

  test("the extra job runs on the goblin lane, Builder 7", () => {
    const goblin = of("goblin");
    expect(goblin).toHaveLength(1);
    expect(goblin[0]).toMatchObject({
      key: "goblin:1",
      label: "Builder 7",
      current: { name: "Multi-Gear Tower", fromLevel: 3, toLevel: 4, flags: { extra: true } },
    });
    expect(ist(goblin[0]!.current!.finishAt)).toBe("Sat 12 Dec, 23:39");
  });

  test("no goblin lane without an extra job", () => {
    const plain = { ...parsed, jobs: parsed.jobs.filter((j) => !j.flags.extra) };
    expect(buildLanes(plain, staticData).lanes.some((l) => l.kind === "goblin")).toBe(false);
  });

  test("lab, pet and Builder Base lanes", () => {
    const [lab] = of("lab");
    expect(lab).toMatchObject({
      label: "Laboratory",
      current: { name: "Thrower", fromLevel: 4, toLevel: 5 },
    });
    expect(ist(lab!.current!.finishAt)).toBe("Thu 10 Dec, 02:52");

    const [pet] = of("pet");
    expect(pet).toMatchObject({ label: "Pet House", current: { name: "Angry Jelly" } });
    expect(ist(pet!.current!.finishAt)).toBe("Tue 8 Dec, 11:45");

    const bb = of("bb_builder");
    // Master Builder, O.T.T.O (Outpost at Builder Hall 10) and B.O.T.O (Shack built).
    expect(bb).toHaveLength(3);
    expect(bb[0]).toMatchObject({ label: "BB Builder 1", current: { name: "O.T.T.O's Outpost" } });
    expect(ist(bb[0]!.current!.finishAt)).toBe("Tue 8 Dec, 07:46");
    expect(bb[1]!.current).toBeNull();
    expect(bb[2]!.current).toBeNull();
  });

  test("helper lanes with ready times", () => {
    const helpers = of("helper");
    expect(helpers.map((h) => [h.label, h.readyAt])).toEqual([
      ["Builder's Apprentice", EXPORT_TS + 5252],
      ["Lab Assistant", EXPORT_TS + 5252],
      ["Alchemist", EXPORT_TS],
    ]);
  });

  test("default builder count is the six huts with no warnings", () => {
    expect(parsed.hutCount).toBe(6);
    expect(of("builder")).toHaveLength(6);
    expect(warnings).toEqual([]);
  });

  test("lane keys are unique", () => {
    expect(new Set(lanes.map((l) => l.key)).size).toBe(lanes.length);
  });
});

describe("buildLanes options", () => {
  const parsed = parsedFixture();

  test("main builders are capped at six", () => {
    const { lanes } = buildLanes(parsed, staticData, { builderCount: 9 });
    expect(lanes.filter((l) => l.kind === "builder")).toHaveLength(6);
    const few = { ...parsed, jobs: parsed.jobs.slice(0, 2), hutCount: 3 };
    const idle = buildLanes(few, staticData, { builderCount: 5 }).lanes;
    expect(idle.filter((l) => l.kind === "builder" && l.current === null).length).toBeGreaterThan(
      0,
    );
  });

  test("a builder count below the running jobs keeps every job and warns", () => {
    const { lanes, warnings } = buildLanes(parsed, staticData, { builderCount: 3 });
    expect(lanes.filter((l) => l.kind === "builder")).toHaveLength(6);
    expect(warnings[0]).toMatch(/lower than the 6 running/);
  });

  test("idle export still has lab, pet and BB lanes", () => {
    const empty = { ...parsed, jobs: [], helpers: [], hutCount: 2 };
    const { lanes } = buildLanes(empty, staticData);
    expect(lanes.map((l) => l.key)).toEqual([
      "builder:1",
      "builder:2",
      "lab:1",
      "pet:1",
      "bb_builder:1",
      "bb_builder:2",
      "bb_builder:3",
      "bb_lab:1",
    ]);
    expect(lanes.every((l) => l.current === null)).toBe(true);
  });

  test("unknown IDs show as Unknown (ID n) and warn", () => {
    const job = { ...parsed.jobs[0]!, itemId: 1999999 };
    const { lanes, warnings } = buildLanes({ ...parsed, jobs: [job] }, staticData);
    expect(lanes[0]!.current!.name).toBe("Unknown (ID 1999999)");
    expect(lanes[0]!.current!.nameKnown).toBe(false);
    expect(warnings).toContain("Unknown item ID 1999999 in buildings.");
  });
});

describe("secondsLeft", () => {
  const { lanes } = buildLanes(parsedFixture(), staticData);
  test("uses the passed-in now", () => {
    const b1 = lanes[0]!;
    expect(secondsLeft(b1, EXPORT_TS)).toBe(411369);
    expect(secondsLeft(b1, EXPORT_TS + 411369 + 10)).toBe(0);
    expect(
      secondsLeft(
        lanes.find((l) => l.kind === "bb_builder" && !l.current)!,
        EXPORT_TS,
      ),
    ).toBe(0);
  });
});

describe("builderBaseBuilders", () => {
  const parsed = parsedFixture();
  const without = (id: number) => ({
    ...parsed,
    instances: parsed.instances.filter((i) => !(i.section === "buildings2" && i.itemId === id)),
  });

  test("Master Builder, O.T.T.O and B.O.T.O: 3", () => {
    expect(builderBaseBuilders(parsed)).toBe(3);
  });
  test("no B.O.T.O's Shack: 2", () => {
    expect(builderBaseBuilders(without(1000047))).toBe(2);
  });
  test("O.T.T.O only counts from Builder Hall 6", () => {
    expect(builderBaseBuilders({ ...without(1000047), bhLevel: 5 })).toBe(1);
    expect(builderBaseBuilders({ ...without(1000047), bhLevel: 6 })).toBe(2);
  });
  test("no Builder Base at all: the Master Builder alone", () => {
    const none = {
      ...parsed,
      bhLevel: null,
      instances: parsed.instances.filter((i) => i.village === "home"),
    };
    expect(builderBaseBuilders(none)).toBe(1);
  });
  test("an explicit count still wins", () => {
    const { lanes } = buildLanes(parsed, staticData, { bbBuilderCount: 2 });
    expect(lanes.filter((l) => l.kind === "bb_builder")).toHaveLength(2);
  });
});
