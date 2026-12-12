import { describe, expect, test } from "vitest";
import { formatLocal } from "../src/format";
import { MAX_EXPORT_BYTES, parseExport } from "../src/parse";
import { fixtureJson, fixtureText, parsedFixture } from "./fixture";

const EXPORT_TS = 1796632285; // Mon 7 Dec 2026 14:01:25 IST
const IST = "Asia/Kolkata";

/** Copied verbatim from docs/DATA_FORMAT.md "Worked example". Never derive these from the fixture. */
const JOB_TABLE = [
  {
    section: "buildings",
    id: 1000071,
    lvl: 12,
    timer: 411369,
    ist: "Sat 12 Dec 08:17",
    helper: true,
    extra: false,
  },
  {
    section: "buildings",
    id: 1000079,
    lvl: 3,
    timer: 466713,
    ist: "Sat 12 Dec 23:39",
    helper: false,
    extra: true,
  },
  {
    section: "buildings",
    id: 1000003,
    lvl: 19,
    timer: 586065,
    ist: "Mon 14 Dec 08:49",
    helper: false,
    extra: false,
  },
  {
    section: "buildings",
    id: 1000107,
    lvl: 1,
    timer: 707783,
    ist: "Tue 15 Dec 18:37",
    helper: false,
    extra: false,
  },
  {
    section: "buildings",
    id: 1000108,
    lvl: 1,
    timer: 773591,
    ist: "Wed 16 Dec 12:54",
    helper: false,
    extra: false,
  },
  {
    section: "buildings",
    id: 1000003,
    lvl: 19,
    timer: 950156,
    ist: "Fri 18 Dec 13:57",
    helper: false,
    extra: false,
  },
  {
    section: "buildings",
    id: 1000108,
    lvl: 1,
    timer: 1052364,
    ist: "Sat 19 Dec 18:20",
    helper: false,
    extra: false,
  },
  {
    section: "units",
    id: 4000132,
    lvl: 4,
    timer: 219066,
    ist: "Thu 10 Dec 02:52",
    helper: true,
    extra: false,
  },
  {
    section: "pets",
    id: 73000011,
    lvl: 12,
    timer: 78242,
    ist: "Tue 8 Dec 11:45",
    helper: false,
    extra: false,
  },
  {
    section: "buildings2",
    id: 1000078,
    lvl: 8,
    timer: 63893,
    ist: "Tue 8 Dec 07:46",
    helper: false,
    extra: false,
  },
] as const;

const HELPER_TABLE = [
  { id: 93000000, lvl: 5, cooldown: 5252, ist: "Mon 7 Dec 15:28" },
  { id: 93000001, lvl: 4, cooldown: 5252, ist: "Mon 7 Dec 15:28" },
] as const;

/** The table omits the comma that the display format (NOTIFICATIONS.md) uses. */
const asTable = (s: string) => s.replace(", ", " ");

describe("parseExport on the sample fixture", () => {
  const p = parsedFixture();

  test("top-level fields", () => {
    expect(p.tag).toBe("#LR829QJQP");
    expect(p.exportedAt).toBe(EXPORT_TS);
    expect(asTable(formatLocal(p.exportedAt, IST))).toBe("Mon 7 Dec 14:01");
    expect(p.thLevel).toBe(19);
    expect(p.bhLevel).toBe(10);
    expect(p.hutCount).toBe(6); // 5 Builder's Huts + B.O.B's Hut
  });

  test("reproduces every running job in the DATA_FORMAT table, in UTC and IST", () => {
    expect(p.jobs).toHaveLength(JOB_TABLE.length);
    const remaining = [...p.jobs];
    for (const row of JOB_TABLE) {
      const idx = remaining.findIndex(
        (j) => j.section === row.section && j.itemId === row.id && j.timerSec === row.timer,
      );
      expect(idx, `missing job ${row.id} timer ${row.timer}`).toBeGreaterThanOrEqual(0);
      const job = remaining.splice(idx, 1)[0]!;
      expect(job.fromLevel).toBe(row.lvl);
      expect(job.toLevel).toBe(row.lvl + 1);
      expect(job.finishAt).toBe(EXPORT_TS + row.timer); // UTC storage
      expect(asTable(formatLocal(job.finishAt, IST))).toBe(row.ist); // IST display
      expect(job.flags).toEqual({ helperRecurrent: row.helper, extra: row.extra });
    }
  });

  test("helpers reproduce the table", () => {
    for (const row of HELPER_TABLE) {
      const h = p.helpers.find((x) => x.itemId === row.id)!;
      expect(h.level).toBe(row.lvl);
      expect(h.cooldownSec).toBe(row.cooldown);
      expect(h.readyAt).toBe(EXPORT_TS + row.cooldown);
      expect(asTable(formatLocal(h.readyAt, IST))).toBe(row.ist);
    }
    const third = p.helpers.find((x) => x.itemId === 93000002)!;
    expect(third).toEqual({ itemId: 93000002, level: 7, cooldownSec: null, readyAt: EXPORT_TS });
  });

  test("lane kinds follow the section rules", () => {
    const kinds = p.jobs.map((j) => j.laneKind);
    expect(kinds.filter((k) => k === "builder")).toHaveLength(6);
    // The `extra: true` Multi-Gear Tower runs on the event (goblin) builder.
    expect(p.jobs.filter((j) => j.laneKind === "goblin").map((j) => j.itemId)).toEqual([1000079]);
    expect(kinds.filter((k) => k === "lab")).toHaveLength(1);
    expect(kinds.filter((k) => k === "pet")).toHaveLength(1);
    expect(kinds.filter((k) => k === "bb_builder")).toHaveLength(1);
    expect(p.jobs.find((j) => j.itemId === 1000078)!.village).toBe("builder");
  });

  test("duplicates become separate instances, grouped counts are expanded", () => {
    const storages = p.instances.filter((i) => i.section === "buildings" && i.itemId === 1000003);
    expect(storages.map((s) => [s.level, s.running, s.index])).toEqual([
      [19, true, 0],
      [19, true, 1],
      [19, false, 2],
      [19, false, 3],
    ]);
    const crafting = p.instances.filter((i) => i.itemId === 1000097);
    expect(crafting).toEqual([expect.objectContaining({ level: null, running: false })]);
    expect(p.instances.find((i) => i.itemId === 1000013 && i.gearUp)).toBeDefined();
  });

  test("the fixture produces no warnings", () => {
    expect(p.warnings).toEqual([]);
  });

  test("accepts an already-parsed object and does not mutate it", () => {
    const copy = structuredClone(fixtureJson);
    const r = parseExport(copy);
    expect(r.ok).toBe(true);
    expect(copy).toEqual(fixtureJson);
  });
});

describe("parseExport validation", () => {
  const base = { tag: "#ABC123", timestamp: 1_700_000_000 };

  test("rejects input over 1 MB before parsing", () => {
    const big = JSON.stringify({ ...base, pad: "x".repeat(MAX_EXPORT_BYTES) });
    const r = parseExport(big);
    expect(r).toMatchObject({ ok: false, error: { code: "too_large" } });
  });

  test("rejects a large object too", () => {
    const r = parseExport({ ...base, pad: "x".repeat(MAX_EXPORT_BYTES) });
    expect(r).toMatchObject({ ok: false, error: { code: "too_large" } });
  });

  test("the fixture itself is under the limit", () => {
    expect(new TextEncoder().encode(fixtureText).length).toBeLessThan(MAX_EXPORT_BYTES);
  });

  test("rejects invalid JSON", () => {
    expect(parseExport("{not json")).toMatchObject({ ok: false, error: { code: "invalid_json" } });
  });

  test.each([
    ["missing tag", { timestamp: 1 }],
    ["bad tag", { tag: "<script>", timestamp: 1 }],
    ["missing timestamp", { tag: "#ABC123" }],
    ["negative timer", { ...base, buildings: [{ data: 1000003, lvl: 1, timer: -5 }] }],
    ["string id", { ...base, buildings: [{ data: "1000003", lvl: 1 }] }],
    ["array root", [1, 2, 3]],
  ])("rejects %s", (_name, input) => {
    const r = parseExport(JSON.stringify(input));
    expect(r).toMatchObject({ ok: false, error: { code: "invalid_shape" } });
    if (!r.ok) expect(r.error.issues?.length).toBeGreaterThan(0);
  });

  test("tolerates unknown sections and odd shapes", () => {
    const r = parseExport({
      ...base,
      boosts: {},
      house_parts: [1, 2],
      newThing: { a: 1 },
      obstacles2: [],
    });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.jobs).toEqual([]);
  });

  test("ignores wall timers with a warning", () => {
    const r = parseExport({ ...base, buildings: [{ data: 1000010, lvl: 15, timer: 100 }] });
    expect(r.ok && r.value.jobs).toEqual([]);
    expect(r.ok && r.value.warnings[0]).toMatch(/Wall timer/);
  });

  test("keeps timers in unmapped sections with a warning", () => {
    const r = parseExport({ ...base, guardians: [{ data: 107000000, lvl: 2, timer: 60 }] });
    expect(r.ok && r.value.jobs).toEqual([
      expect.objectContaining({ laneKind: null, finishAt: base.timestamp + 60 }),
    ]);
    expect(r.ok && r.value.warnings.some((w) => w.includes("unmapped section guardians"))).toBe(
      true,
    );
  });

  test("warns when the Town Hall is missing", () => {
    const r = parseExport(base);
    expect(r.ok && r.value.thLevel).toBeNull();
    expect(r.ok && r.value.warnings).toContain("No Town Hall (ID 1000001) found in buildings.");
  });
});

test("bounds grouped copies before expanding a village", () => {
  const entry = { data: 1000010, lvl: 1, cnt: 1000 };
  const village = { tag: fixtureJson.tag, timestamp: EXPORT_TS };
  expect(parseExport({ ...village, buildings: [{ ...entry, cnt: 1001 }] }).ok).toBe(false);
  const full = { ...village, buildings: Array(10).fill(entry) };
  expect(parseExport(full).ok).toBe(true);
  expect(parseExport(JSON.stringify({ ...full, traps: [{ data: 12000000 }] }))).toMatchObject({
    ok: false,
    error: { code: "too_large" },
  });
});
