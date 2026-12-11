import { staticData } from "@builderqueue/core";
import { describe, expect, test } from "vitest";
import { defaultBuilderCount, summarizeImport, toImportRows, toIso } from "../src/importRows";
import { parsedFixture } from "./fixture";

const TS = 1796632285;

describe("toImportRows on the fixture", () => {
  const parsed = parsedFixture();
  const rows = toImportRows(parsed, staticData);

  test("account fields in UTC", () => {
    expect(rows.tag).toBe("#LR829QJQP");
    expect(rows.thLevel).toBe(19);
    expect(rows.builderCount).toBe(6);
    expect(rows.exportedAt).toBe("2026-12-07T08:31:25.000Z"); // 14:01:25 IST
    expect(rows.warnings).toEqual([]);
  });

  test("16 lanes: 6 builders, Builder 7, lab, pet, 3 BB, Star Laboratory, 3 helpers", () => {
    const count = (k: string) => rows.lanes.filter((l) => l.kind === k).length;
    expect([
      count("builder"),
      count("goblin"),
      count("lab"),
      count("pet"),
      count("bb_builder"),
      count("bb_lab"),
      count("helper"),
    ]).toEqual([6, 1, 1, 1, 3, 1, 3]);
  });

  test("builder 1 is the Hero Hall finishing 08:17:34 IST, stored as UTC", () => {
    expect(rows.lanes[0]).toEqual({
      kind: "builder",
      slot: 1,
      current_item_id: 1000071,
      current_from_level: 12,
      finish_at: "2026-12-12T02:47:34.000Z",
      flags: { helper_recurrent: true },
    });
    expect(rows.lanes.find((l) => l.kind === "goblin")).toEqual({
      kind: "goblin",
      slot: 1,
      current_item_id: 1000079,
      current_from_level: 3,
      finish_at: toIso(TS + 466713),
      flags: { extra: true },
    });
  });

  test("every busy lane's finish_at equals timestamp + timer", () => {
    for (const job of parsed.jobs) {
      const lane = rows.lanes.find((l) => l.finish_at === toIso(TS + job.timerSec));
      expect(lane, `no lane for ${job.itemId}`).toBeDefined();
    }
  });

  test("helper lanes store ready time; no cooldown means ready (null)", () => {
    const helpers = rows.lanes.filter((l) => l.kind === "helper");
    expect(helpers.map((h) => [h.current_item_id, h.current_from_level, h.finish_at])).toEqual([
      [93000000, 5, "2026-12-07T09:58:57.000Z"],
      [93000001, 4, "2026-12-07T09:58:57.000Z"],
      [93000002, 7, null],
    ]);
  });

  test("idle BB lane has no job", () => {
    const bb = rows.lanes.filter((l) => l.kind === "bb_builder");
    expect(bb[1]).toMatchObject({ slot: 2, current_item_id: null, finish_at: null, flags: {} });
  });
});

describe("builder count", () => {
  const parsed = parsedFixture();
  test("default is the six huts; the event builder isn't counted", () =>
    expect(defaultBuilderCount(parsed)).toBe(6));
  test("a saved count above six is capped on re-import", () => {
    const rows = toImportRows(parsed, staticData, { builderCount: 9 });
    expect(rows.builderCount).toBe(6);
    expect(rows.lanes.filter((l) => l.kind === "builder")).toHaveLength(6);
  });
  test("a smaller saved count never hides running jobs", () => {
    expect(toImportRows(parsed, staticData, { builderCount: 3 }).builderCount).toBe(6);
  });
});

describe("summarizeImport (PRD F1)", () => {
  test("matches the acceptance numbers", () => {
    expect(summarizeImport(parsedFixture(), staticData)).toEqual({
      tag: "#LR829QJQP",
      thLevel: 19,
      exportedAt: TS,
      busyBuilders: 6,
      totalBuilders: 6,
      eventBuilder: { busy: true, finishAt: TS + 466713 },
      lab: { busy: true, finishAt: TS + 219066 },
      pet: { busy: true, finishAt: TS + 78242 },
      builderBase: { busy: 1, total: 3 },
      starLab: { busy: false, finishAt: null },
      helpers: 3,
    });
  });
});
