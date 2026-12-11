import type { StaticData } from "./staticData";
import type { LaneKind, ParsedExport, RunningJob } from "./types";

export interface LaneJob {
  itemId: number;
  name: string;
  nameKnown: boolean;
  fromLevel: number;
  toLevel: number;
  finishAt: number;
  flags: RunningJob["flags"];
}

export interface Lane {
  /** Stable within one build: `${kind}:${slot}`. */
  key: string;
  kind: LaneKind;
  /** 1-based display order within its kind. */
  slot: number;
  label: string;
  current: LaneJob | null;
  /** Helper lanes only: when the helper can be assigned again (UTC seconds). */
  readyAt?: number;
  helperItemId?: number;
}

export interface BuildLanesOptions {
  /** Total home builders. Default: max(Builder's Hut count, running home jobs). */
  builderCount?: number;
  /** Builder Base builders. Default: read from the export, see `builderBaseBuilders`. */
  bbBuilderCount?: number;
}

export interface BuildLanesResult {
  lanes: Lane[];
  warnings: string[];
}

const LABELS: Record<Exclude<LaneKind, "helper">, (slot: number, many: boolean) => string> = {
  builder: (s) => `Builder ${s}`,
  goblin: () => `Builder ${MAX_HOME_BUILDERS + 1}`,
  lab: (s, many) => (many ? `Laboratory ${s}` : "Laboratory"),
  pet: (s, many) => (many ? `Pet House ${s}` : "Pet House"),
  bb_builder: (s) => `BB Builder ${s}`,
  bb_lab: () => "Star Laboratory",
};

/** Five Builder's Huts plus B.O.B.'s hut. The event builder comes on top, as its own lane. */
export const MAX_HOME_BUILDERS = 6;

const OTTO_OUTPOST_ID = 1000078;
const BOTO_SHACK_ID = 1000047;

/**
 * Builder Base builders the export shows: the Master Builder, O.T.T.O once O.T.T.O's Outpost
 * stands at Builder Hall 6 or higher, and B.O.T.O once B.O.T.O's Shack is built. 1 to 3.
 * Before any Builder Hall data the Master Builder alone is assumed.
 */
export function builderBaseBuilders(parsed: ParsedExport): number {
  const has = (id: number) =>
    parsed.instances.some((i) => i.section === "buildings2" && i.itemId === id);
  const otto = has(OTTO_OUTPOST_ID) && (parsed.bhLevel ?? 0) >= 6 ? 1 : 0;
  const boto = has(BOTO_SHACK_ID) ? 1 : 0;
  return 1 + otto + boto;
}

function byFinish(a: RunningJob, b: RunningJob) {
  return a.finishAt - b.finishAt || a.itemId - b.itemId;
}

export function buildLanes(
  parsed: ParsedExport,
  data: StaticData,
  options: BuildLanesOptions = {},
): BuildLanesResult {
  const warnings: string[] = [];
  const toJob = (j: RunningJob): LaneJob => {
    const { name, known } = data.nameOf(j.itemId);
    if (!known) warnings.push(`Unknown item ID ${j.itemId} in ${j.section}.`);
    return {
      itemId: j.itemId,
      name,
      nameKnown: known,
      fromLevel: j.fromLevel,
      toLevel: j.toLevel,
      finishAt: j.finishAt,
      flags: j.flags,
    };
  };

  const group = (kind: Exclude<LaneKind, "helper">, minLanes: number): Lane[] => {
    const running = parsed.jobs.filter((j) => j.laneKind === kind).sort(byFinish);
    const total = Math.max(minLanes, running.length);
    const many = total > 1;
    return Array.from({ length: total }, (_, i) => ({
      key: `${kind}:${i + 1}`,
      kind,
      slot: i + 1,
      label: LABELS[kind](i + 1, many),
      current: running[i] ? toJob(running[i]) : null,
    }));
  };

  const runningHome = parsed.jobs.filter((j) => j.laneKind === "builder").length;
  const builderCount = Math.max(
    runningHome,
    Math.min(MAX_HOME_BUILDERS, options.builderCount ?? parsed.hutCount),
  );
  if (options.builderCount !== undefined && options.builderCount < runningHome) {
    warnings.push(
      `Builder count ${options.builderCount} is lower than the ${runningHome} running home upgrades; showing ${runningHome} lanes.`,
    );
  }
  const bbCount = options.bbBuilderCount ?? builderBaseBuilders(parsed);

  const helperLanes: Lane[] = parsed.helpers.map((h, i) => {
    const { name } = data.nameOf(h.itemId);
    return {
      key: `helper:${i + 1}`,
      kind: "helper",
      slot: i + 1,
      label: name,
      current: null,
      readyAt: h.readyAt,
      helperItemId: h.itemId,
    };
  });

  return {
    lanes: [
      ...group("builder", builderCount),
      // Present only while the export has an `extra` job; never planned.
      ...group("goblin", 0),
      ...group("lab", 1),
      ...group("pet", 1),
      ...group("bb_builder", bbCount),
      ...group("bb_lab", 1),
      ...helperLanes,
    ],
    warnings,
  };
}

/** Seconds until the lane frees; 0 when idle or already done. `now` is UTC epoch seconds. */
export function secondsLeft(lane: Lane, now: number): number {
  const end = lane.current?.finishAt ?? lane.readyAt;
  return end === undefined ? 0 : Math.max(0, end - now);
}
