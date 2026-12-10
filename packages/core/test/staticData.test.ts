import { describe, expect, test } from "vitest";
import { createStaticData, staticData, unknownName } from "../src/staticData";
import { normalizeClashKing } from "../src/static/normalize";
import { fixtureJson, parsedFixture } from "./fixture";

/** Names confirmed in ClashKingAssets for every timer/helper ID in the fixture. */
const EXPECTED_NAMES: Record<number, string> = {
  1000071: "Hero Hall",
  1000079: "Multi-Gear Tower",
  1000003: "Elixir Storage",
  1000107: "Spiky Tower",
  1000108: "Firecracker Tower",
  4000132: "Thrower",
  73000011: "Angry Jelly",
  1000078: "O.T.T.O's Outpost",
  93000000: "Builder's Apprentice",
  93000001: "Lab Assistant",
  93000002: "Alchemist",
};

const COSMETIC = new Set([
  "decos",
  "decos2",
  "obstacles",
  "obstacles2",
  "skins",
  "skins2",
  "sceneries",
  "sceneries2",
  "house_parts",
  "emotes",
  "building_variants",
  "building_variants2",
  "boosts",
]);

describe("static data covers the export", () => {
  const parsed = parsedFixture();

  test("records its source and version", () => {
    expect(staticData.source.name).toBe("ClashKingAssets");
    expect(staticData.version).toMatch(/^[0-9a-f]{7}$/);
  });

  test("every timer ID in the fixture resolves to a real name", () => {
    const unresolved = parsed.jobs
      .filter((j) => !staticData.nameOf(j.itemId).known)
      .map((j) => j.itemId);
    expect(unresolved).toEqual([]);
    for (const j of parsed.jobs)
      expect(staticData.nameOf(j.itemId).name).toBe(EXPECTED_NAMES[j.itemId]);
  });

  test("every helper ID resolves", () => {
    for (const h of parsed.helpers)
      expect(staticData.nameOf(h.itemId).name).toBe(EXPECTED_NAMES[h.itemId]);
  });

  test("village of Builder Base items is builder", () => {
    expect(staticData.lookup(1000078)?.village).toBe("builder");
    expect(staticData.lookup(1000107)?.village).toBe("home");
  });

  test("report: non-cosmetic fixture IDs missing from static data", () => {
    // Informational gate: equipment upgrades have no timers, so these two don't block lanes.
    // If this list grows, update docs/OPEN_QUESTIONS.md.
    const missing = new Set<string>();
    for (const [section, list] of Object.entries(fixtureJson)) {
      if (COSMETIC.has(section) || !Array.isArray(list)) continue;
      for (const e of list as Array<{ data?: number }>) {
        if (typeof e?.data === "number" && !staticData.lookup(e.data))
          missing.add(`${section}:${e.data}`);
      }
    }
    // May shrink when a data sync names them (that's the point of the sync), never grow.
    expect(["equipment:90000062", "equipment:90000063"]).toEqual(
      expect.arrayContaining([...missing]),
    );
  });

  test("level convention: no export timer exceeds the full static duration", () => {
    for (const j of parsed.jobs) {
      const lvl = staticData.level(j.itemId, j.toLevel);
      expect(lvl, `no static level ${j.toLevel} for ${j.itemId}`).toBeDefined();
      expect(j.timerSec, `${j.itemId} L${j.fromLevel}->${j.toLevel}`).toBeLessThanOrEqual(
        lvl!.durationSec,
      );
    }
  });
});

describe("lookups", () => {
  test("unknown IDs never get an invented name", () => {
    expect(staticData.nameOf(999)).toEqual({ name: "Unknown (ID 999)", known: false });
    expect(unknownName(1000108)).toBe("Unknown (ID 1000108)");
  });

  test("nextLevel returns cost and time to reach the next level", () => {
    const next = staticData.nextLevel(1000107, 1)!; // Spiky Tower 1 -> 2
    expect(next).toMatchObject({ level: 2, resource: "dark_elixir", thRequired: 19 });
    expect(next.durationSec).toBeGreaterThan(0);
    expect(staticData.nextLevel(1000107, 99)).toBeUndefined();
  });

  test("upgradeable lists idle instances allowed at the current TH, shortest first", () => {
    const opts = staticData.upgradeable(parsedFixture());
    expect(opts.length).toBeGreaterThan(0);
    expect(opts.every((o) => !o.instance.running)).toBe(true);
    const home = opts.filter((o) => o.instance.village === "home");
    expect(home.every((o) => o.next.thRequired === null || o.next.thRequired <= 19)).toBe(true);
    expect(opts.some((o) => [1000010, 1000033].includes(o.instance.itemId))).toBe(false); // walls
    for (let i = 1; i < opts.length; i++) {
      expect(opts[i]!.next.durationSec).toBeGreaterThanOrEqual(opts[i - 1]!.next.durationSec);
    }
  });
});

describe("upgradeable gates Builder Base items by Builder Hall level", () => {
  test("a BH5 account sees no Builder Base option that needs BH6+", () => {
    const p = { ...parsedFixture(), bhLevel: 5 };
    const bb = staticData.upgradeable(p).filter((o) => o.instance.village === "builder");
    const all = staticData
      .upgradeable(parsedFixture())
      .filter((o) => o.instance.village === "builder");
    expect(all.some((o) => (o.next.thRequired ?? 0) > 5)).toBe(true); // the gate has something to remove
    expect(bb.every((o) => o.next.thRequired === null || o.next.thRequired <= 5)).toBe(true);
    expect(bb.length).toBeLessThan(all.length);
  });
});

describe("normalizeClashKing", () => {
  const raw = {
    buildings: [
      {
        _id: 1,
        name: "Hut",
        village: "home",
        upgrade_resource: "Gold",
        levels: [
          { level: 1, build_cost: 0, build_time: 0, required_townhall: 1 },
          { level: 2, build_cost: 500, build_time: 60, required_townhall: 2 },
        ],
      },
    ],
    troops: [
      {
        _id: 2,
        name: "Troop",
        village: "home",
        upgrade_resource: "Dark Elixir",
        levels: [
          {
            level: 1,
            upgrade_cost: 100,
            upgrade_time: 3600,
            required_townhall: 7,
            required_lab_level: null,
          },
          {
            level: 2,
            upgrade_cost: 0,
            upgrade_time: 0,
            required_townhall: 8,
            required_lab_level: 6,
          },
        ],
      },
    ],
    helpers: [
      {
        _id: 3,
        name: "Helper",
        upgrade_resource: "Gems",
        levels: [
          { level: 1, upgrade_cost: 0, required_townhall: 9, boost_multiplier: 1 },
          { level: 2, upgrade_cost: 500, required_townhall: 10, boost_multiplier: 2 },
        ],
      },
    ],
    junk: [{ name: "no id" }],
  };
  const items = normalizeClashKing(raw);

  test("buildings keep to-level costs", () => {
    expect(items["1"]!.levels[1]).toMatchObject({
      level: 2,
      cost: 500,
      durationSec: 60,
      resource: "gold",
      thRequired: 2,
    });
  });

  test("research shifts from-level costs onto the level they reach", () => {
    expect(items["2"]!.levels[0]).toMatchObject({ level: 1, cost: 0, durationSec: 0 });
    expect(items["2"]!.levels[1]).toMatchObject({
      level: 2,
      cost: 100,
      durationSec: 3600,
      resource: "dark_elixir",
      thRequired: 8,
      requires: { building: "laboratory", level: 6 },
    });
  });

  test("helpers keep gem cost to reach each level, TH requirement and boost", () => {
    expect(items["3"]!.levels).toEqual([
      {
        level: 1,
        cost: 0,
        resource: "gems",
        durationSec: 0,
        thRequired: 9,
        requires: null,
        boost: 1,
      },
      {
        level: 2,
        cost: 500,
        resource: "gems",
        durationSec: 0,
        thRequired: 10,
        requires: null,
        boost: 2,
      },
    ]);
  });

  test("junk entries are skipped", () => {
    expect(Object.keys(items)).toEqual(["1", "2", "3"]);
  });

  test("createStaticData works on a custom file", () => {
    const sd = createStaticData({
      source: { name: "t", repo: "", path: "", commit: "abc", license: "" },
      version: "abc",
      fetchedAt: "",
      items,
    });
    expect(sd.nameOf(2).name).toBe("Troop");
  });
});
