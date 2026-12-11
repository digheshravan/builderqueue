import { describe, expect, test } from "vitest";
import { buildLanes } from "../src/lanes";
import { reconcile, keepSlots, type SlotLane } from "../src/reconcile";
import { staticData } from "../src/staticData";
import type { LaneKind } from "../src/types";
import { parsedFixture } from "./fixture";

const fixture = (): SlotLane[] =>
  buildLanes(parsedFixture(), staticData).lanes.map((l) => ({
    kind: l.kind,
    slot: l.slot,
    itemId: l.current?.itemId ?? null,
    fromLevel: l.current?.fromLevel ?? null,
    finishAt: l.current?.finishAt ?? null,
  }));
const idle = (kind: LaneKind, slot: number): SlotLane => ({
  kind,
  slot,
  itemId: null,
  fromLevel: null,
  finishAt: null,
});
const builder = (l: SlotLane[], slot: number) =>
  l.find((x) => x.kind === "builder" && x.slot === slot)!;

/** What a fresh buildLanes would produce: builder jobs renumbered by finish time. */
function renumbered(jobs: SlotLane[]): SlotLane[] {
  const sorted = jobs
    .filter((j) => j.kind === "builder" && j.itemId !== null)
    .sort((a, b) => a.finishAt! - b.finishAt!);
  const count = fixture().filter((l) => l.kind === "builder").length;
  return Array.from({ length: count }, (_, i) =>
    sorted[i] ? { ...sorted[i]!, slot: i + 1 } : idle("builder", i + 1),
  );
}

describe("keepSlots", () => {
  test("re-importing the same export is a no-op", () => {
    expect(keepSlots(fixture(), fixture(), idle)).toEqual(fixture());
  });

  test("a boosted job keeps its slot even when it now finishes first", () => {
    const old = fixture();
    const boosted = old.map((l) =>
      l.kind === "builder" && l.slot === 5
        ? { ...l, finishAt: builder(old, 1).finishAt! - 100 }
        : l,
    );
    const out = keepSlots(old, renumbered(boosted), idle);
    for (let slot = 1; slot <= 6; slot++) {
      expect(builder(out, slot).itemId).toBe(builder(old, slot).itemId);
    }
    expect(builder(out, 5).finishAt).toBe(builder(boosted, 5).finishAt);
  });

  test("a new job takes the completed job's slot; others don't move", () => {
    const old = fixture();
    const started = { ...builder(old, 1), itemId: 1000008, fromLevel: 3, finishAt: 2_000_000_000 };
    const next = old.map((l) => (l.kind === "builder" && l.slot === 1 ? started : l));
    const out = keepSlots(old, renumbered(next), idle);
    expect(builder(out, 1)).toEqual(started);
    for (let slot = 2; slot <= 6; slot++) expect(builder(out, slot)).toEqual(builder(old, slot));
  });

  test("duplicate buildings pair by closest finish", () => {
    const job = (slot: number, finishAt: number): SlotLane => ({
      kind: "builder",
      slot,
      itemId: 1,
      fromLevel: 1,
      finishAt,
    });
    const out = keepSlots([job(1, 200), job(2, 100)], [job(1, 95), job(2, 190)], idle);
    expect(out).toEqual([job(1, 190), job(2, 95)]);
  });

  test("a matched job above the new lane count keeps its slot", () => {
    const old = fixture();
    const only = old.filter((l) => l.kind === "builder" && l.slot === 6);
    const out = keepSlots(old, [{ ...only[0]!, slot: 1 }], idle);
    expect(out).toEqual([idle("builder", 1), only[0]]);
  });

  test("a hut job saved above six moves down to a free slot", () => {
    const job = (slot: number, itemId: number): SlotLane => ({
      kind: "builder",
      slot,
      itemId,
      fromLevel: 1,
      finishAt: 1000 + itemId,
    });
    // Saved when the event builder was Builder 2: huts on 1 and 3–7.
    const old = [
      job(1, 1),
      idle("builder", 2),
      job(3, 3),
      job(4, 4),
      job(5, 5),
      job(6, 6),
      job(7, 7),
    ];
    const incoming = [1, 3, 4, 5, 6, 7].map((id, i) => job(i + 1, id));
    const out = keepSlots(old, incoming, idle).filter((l) => l.kind === "builder");
    expect(out.map((l) => [l.slot, l.itemId])).toEqual([
      [1, 1],
      [2, 7],
      [3, 3],
      [4, 4],
      [5, 5],
      [6, 6],
    ]);
  });

  test("the goblin lane goes idle when the next export has no extra job", () => {
    const old = fixture();
    const next = old.filter((l) => l.kind !== "goblin");
    const out = keepSlots(old, next, idle);
    expect(out.find((l) => l.kind === "goblin")).toBeUndefined();
    expect(out.filter((l) => l.kind === "builder")).toEqual(
      old.filter((l) => l.kind === "builder"),
    );
  });
});

test("reconciliation pairs only one matching head and retains the continued job", () => {
  const job = parsedFixture().jobs.find((j) => j.laneKind === "builder")!;
  const old = {
    kind: "builder" as const,
    slot: 1,
    itemId: job.itemId,
    fromLevel: job.fromLevel,
    finishAt: job.finishAt,
  };
  const head = { id: "q2", itemId: old.itemId, targetLevel: old.fromLevel + 2 };
  const idle = (kind: LaneKind, slot: number) => ({
    kind,
    slot,
    itemId: null,
    fromLevel: null,
    finishAt: null,
  });
  const incoming: SlotLane[] = [
    { ...old, finishAt: old.finishAt - 60 },
    { ...old, slot: 2, fromLevel: old.fromLevel + 1 },
  ];
  const result = reconcile(
    [old, { ...idle("builder", 2), head }, { ...idle("builder", 3), head: { ...head, id: "q3" } }],
    incoming,
    idle,
  );
  expect(result.started).toEqual(["q2"]);
  expect(result.diff.boosted).toHaveLength(1);
  expect(result.diff.newUnplanned).toEqual([]);
  expect(result.ambiguous).toBe(true);
  expect(reconcile(result.lanes, result.lanes, idle).diff).toEqual({
    completed: [],
    started: [],
    boosted: [],
    newUnplanned: [],
  });
});
