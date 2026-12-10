import { describe, expect, test } from "vitest";
import staticJson from "../packages/core/data/static.json";
import equipmentJson from "../packages/core/data/equipment.json";
import type { StaticDataFile, StaticItem } from "../packages/core/src/static/types";
import {
  diffEquipment,
  diffStatic,
  equipmentDiffIsEmpty,
  renderEquipmentDiff,
  renderStaticDiff,
  staticDiffIsEmpty,
  type EquipmentFile,
} from "./data-diff-lib";

type Supercharge = {
  resource: "gold";
  thRequired: number;
  levels: { level: number; cost: number; durationSec: number }[];
};
type Item = StaticItem & { parentId?: number; supercharge?: Supercharge };
type File = Omit<StaticDataFile, "items"> & { items: Record<string, Item> };

const clone = <T>(v: T): T => structuredClone(v);
const MORTAR = "1000013";
const CANNON = "1000008";
// Synced data as committed, with a known Mortar supercharge so the test doesn't depend on
// which data version is checked in.
const base = clone(staticJson as unknown as File);
base.items[MORTAR]!.supercharge = {
  resource: "gold",
  thRequired: 18,
  levels: [
    { level: 1, cost: 9_000_000, durationSec: 345_600 },
    { level: 2, cost: 7_000_000, durationSec: 518_400 },
  ],
};

function updated(): { next: File; plain: Item } {
  const next = clone(base);
  next.version = "abc1234";
  // New equipment named by an update (one of today's unknown IDs from the sample export).
  next.items["90000062"] = {
    id: 90000062,
    name: "Test Gauntlet",
    category: "equipment",
    village: "home",
    levels: [],
  };
  next.items["103000099"] = {
    id: 103000099,
    name: "Test Tower",
    category: "crafted_defenses",
    village: "home",
    levels: [],
  };
  next.items["102000099"] = {
    id: 102000099,
    name: "Test Tower Damage",
    category: "crafted_modules",
    village: "home",
    parentId: 103000099,
    levels: [
      { level: 1, cost: 0, resource: "gold", durationSec: 0, thRequired: 17, requires: null },
    ],
  };
  // A new max level (a TH cap raise) and a rebalanced existing level.
  const cannon = next.items[CANNON]!;
  const top = cannon.levels.at(-1)!;
  cannon.levels.push({ ...top, level: top.level + 1, thRequired: 19 });
  cannon.levels[0]!.cost += 100;
  cannon.levels[0]!.durationSec += 3600;
  // One more Mortar supercharge level, and a supercharge on a building that had none.
  const sc = next.items[MORTAR]!.supercharge!;
  sc.levels.push({ level: sc.levels.length + 1, cost: 1, durationSec: 1 });
  const plain = Object.values(next.items).find(
    (i) => i.category === "buildings" && !i.supercharge && i.levels.length > 5,
  )!;
  plain.supercharge = {
    resource: "gold",
    thRequired: 19,
    levels: [{ level: 1, cost: 1, durationSec: 1 }],
  };
  return { next, plain };
}

describe("diffStatic", () => {
  test("identical files have no changes", () => {
    const d = diffStatic(base, clone(base));
    expect(staticDiffIsEmpty(d)).toBe(true);
    expect(renderStaticDiff(d, base, base)).toContain("No item changes.");
  });

  test("reports new items, crafted defenses, max levels, costs and supercharges", () => {
    const { next, plain } = updated();
    const d = diffStatic(base, next);
    expect(d.added.map((i) => i.id)).toEqual([90000062, 102000099, 103000099]);
    expect(d.maxLevel.map((r) => r.item.id)).toEqual([Number(CANNON)]);
    expect(d.levels).toHaveLength(1);
    expect(d.levels[0]).toMatchObject({ level: 1, item: { id: Number(CANNON) } });
    expect(d.levels[0]!.changes).toEqual([
      expect.stringMatching(/^cost .+ gold → .+ gold$/),
      expect.stringMatching(/^time .+ → .+$/),
    ]);
    expect(d.supercharge.map((r) => [r.item.id, r.change])).toEqual(
      [
        [Number(MORTAR), "levels 2 → 3"],
        [plain.id, "new, 1 levels"],
      ].sort((a, b) => Number(a[0]) - Number(b[0])),
    );

    const md = renderStaticDiff(d, base, next);
    expect(md).toContain("ClashKingAssets 6da8ce8 → abc1234");
    expect(md).toContain("### New items (1)");
    expect(md).toContain("- Test Gauntlet (90000062), equipment");
    expect(md).toContain("### New crafted defenses and modules (2)");
    expect(md).toContain("Test Tower Damage (102000099), crafted_modules of 103000099, max L1");
    expect(md).toMatch(/Cannon \(1000008\): L(\d+) → L\d+/);
    expect(md).toContain("### Costs, times or requirements changed (1)");
    expect(md).toContain("### Supercharges (2)");
  });

  test("reports removed and renamed items", () => {
    const next = clone(base);
    delete next.items[CANNON];
    next.items[MORTAR]!.name = "Big Mortar";
    const d = diffStatic(base, next);
    expect(d.removed.map((i) => i.id)).toEqual([Number(CANNON)]);
    expect(renderStaticDiff(d, base, next)).toContain("1000013: Mortar → Big Mortar");
  });

  test("long lists are truncated", () => {
    const next = clone(base);
    for (let i = 0; i < 30; i++)
      next.items[String(95000000 + i)] = {
        id: 95000000 + i,
        name: `Thing ${i}`,
        category: "troops",
        village: "home",
        levels: [],
      };
    const md = renderStaticDiff(diffStatic(base, next), base, next);
    expect(md).toContain("### New items (30)");
    expect(md).toContain("…and 5 more");
  });
});

describe("diffEquipment", () => {
  const eq = equipmentJson as EquipmentFile;

  test("identical files have no changes", () => {
    const d = diffEquipment(eq, clone(eq));
    expect(equipmentDiffIsEmpty(d)).toBe(true);
    expect(renderEquipmentDiff(d, eq, eq)).toContain("No equipment changes.");
  });

  test("reports new equipment, matched IDs and cost table changes", () => {
    const next = clone(eq);
    next.revision = "f".repeat(40);
    next.gameBuild = "19.40.1";
    next.items.push({
      id: null,
      name: "Test Gauntlet",
      hero: "Barbarian King",
      rarity: "Epic",
      table: 0,
    });
    next.items.find((i) => i.name === "Blizzard Axe")!.id = 90000063;
    const rage = next.items.find((i) => i.id === 90000001)!;
    next.tables.push([...next.tables[rage.table]!.map((r) => [...r]), [20, 9, 9, 9]]);
    rage.table = next.tables.length - 1;

    const d = diffEquipment(eq, next);
    expect(d.added.map((i) => i.name)).toEqual(["Test Gauntlet"]);
    expect(d.idChanged).toEqual([{ name: "Blizzard Axe", before: null, after: 90000063 }]);
    expect(d.tableChanged.map((r) => r.item.id)).toEqual([90000001]);

    const md = renderEquipmentDiff(d, eq, next);
    expect(md).toContain("clash-of-clans-data 25ebfb7 → fffffff");
    expect(md).toContain("Game build 19.32.5 → 19.40.1.");
    expect(md).toContain("Test Gauntlet (no game ID in static data yet), Barbarian King, Epic");
    expect(md).toContain("Blizzard Axe: none → 90000063");
    expect(md).toMatch(/Rage Vial \(90000001\): max L\d+ → L\d+/);
  });
});
