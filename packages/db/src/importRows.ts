import {
  buildLanes,
  helperSpeedsUpTimers,
  MAX_HOME_BUILDERS,
  keepSlots,
  type Lane,
  type ParsedExport,
  type SlotLane,
  type StaticData,
} from "@builderqueue/core";

/** A lanes row as sent to `apply_import` (times as ISO-8601 UTC). */
export interface LaneRow {
  kind: Lane["kind"];
  slot: number;
  current_item_id: number | null;
  current_from_level: number | null;
  finish_at: string | null;
  flags: Record<string, boolean>;
}

export interface ImportRows {
  tag: string;
  thLevel: number | null;
  builderCount: number;
  exportedAt: string;
  lanes: LaneRow[];
  warnings: string[];
}

export interface ImportSummary {
  tag: string;
  thLevel: number | null;
  exportedAt: number;
  busyBuilders: number;
  totalBuilders: number;
  lab: { busy: boolean; finishAt: number | null };
  pet: { busy: boolean; finishAt: number | null };
  builderBase: { busy: number; total: number };
  starLab: { busy: boolean; finishAt: number | null };
  /** Builder 7, the event (goblin) builder, when the export flags a job `extra`. */
  eventBuilder: { busy: boolean; finishAt: number | null };
  helpers: number;
}

function jobFlags(
  f: { helperRecurrent: boolean; extra: boolean } | undefined,
): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  if (f?.helperRecurrent) out.helper_recurrent = true;
  if (f?.extra) out.extra = true;
  return out;
}

export const toIso = (epochSec: number) => new Date(epochSec * 1000).toISOString();

/**
 * Default builder count for a new account: huts incl. B.O.B (at most six), or more if more
 * hut jobs run. The event builder (`extra`) is its own lane and never counted here.
 */
export function defaultBuilderCount(parsed: ParsedExport): number {
  const running = parsed.jobs.filter((j) => j.laneKind === "builder").length;
  return Math.max(running, Math.min(MAX_HOME_BUILDERS, parsed.hutCount));
}

/**
 * Pure mapping from a parsed export to the rows `apply_import` writes.
 * `builderCount` is the account's saved count when re-importing; `manualCount` means the user
 * chose it, so spare huts don't raise it again.
 */
export function toImportRows(
  parsed: ParsedExport,
  data: StaticData,
  opts: { builderCount?: number; manualCount?: boolean } = {},
): ImportRows {
  const running = parsed.jobs.filter((j) => j.laneKind === "builder").length;
  const floor = opts.manualCount ? running : defaultBuilderCount(parsed);
  const builderCount = Math.max(Math.min(MAX_HOME_BUILDERS, opts.builderCount ?? 0), floor);
  const { lanes, warnings } = buildLanes(parsed, data, { builderCount });
  const helperLevel = new Map(parsed.helpers.map((h) => [h.itemId, h]));

  const rows: LaneRow[] = lanes.map((lane) => {
    if (lane.kind === "helper") {
      const h = helperLevel.get(lane.helperItemId!);
      // Level-only helpers (the Alchemist) never get a time: no status, no reminders.
      const timed = lane.helperItemId != null && helperSpeedsUpTimers(data, lane.helperItemId);
      const cooling = timed && h?.cooldownSec != null && h.cooldownSec > 0;
      return {
        kind: lane.kind,
        slot: lane.slot,
        current_item_id: lane.helperItemId ?? null,
        current_from_level: h?.level ?? null,
        finish_at: cooling && lane.readyAt !== undefined ? toIso(lane.readyAt) : null,
        flags: { helper: true },
      };
    }
    const job = lane.current;
    return {
      kind: lane.kind,
      slot: lane.slot,
      current_item_id: job?.itemId ?? null,
      current_from_level: job?.fromLevel ?? null,
      finish_at: job ? toIso(job.finishAt) : null,
      flags: jobFlags(job?.flags),
    };
  });

  return {
    tag: parsed.tag,
    thLevel: parsed.thLevel,
    builderCount,
    exportedAt: toIso(parsed.exportedAt),
    lanes: rows,
    warnings: [...parsed.warnings, ...warnings],
  };
}

/** A stored lane, as read back before a re-import. */
export type StoredLane = Pick<
  LaneRow,
  "kind" | "slot" | "current_item_id" | "current_from_level" | "finish_at"
>;

const toSlotLane = <T extends StoredLane>(row: T): T & SlotLane => ({
  ...row,
  itemId: row.current_item_id,
  fromLevel: row.current_from_level,
  finishAt: row.finish_at ? Date.parse(row.finish_at) / 1000 : null,
});

/** Keeps jobs that were already running on the lane (and queue) they had. */
export function keepLaneSlots(previous: StoredLane[], rows: LaneRow[]): LaneRow[] {
  const idle = (kind: Lane["kind"], slot: number) =>
    toSlotLane<LaneRow>({
      kind,
      slot,
      current_item_id: null,
      current_from_level: null,
      finish_at: null,
      flags: {},
    });
  return keepSlots(previous.map(toSlotLane), rows.map(toSlotLane), idle).map((r) => ({
    kind: r.kind,
    slot: r.slot,
    current_item_id: r.current_item_id,
    current_from_level: r.current_from_level,
    finish_at: r.finish_at,
    flags: r.flags,
  }));
}

/** The F1 summary shown after an import. */
export function summarizeImport(parsed: ParsedExport, data: StaticData): ImportSummary {
  const { lanes } = buildLanes(parsed, data, { builderCount: defaultBuilderCount(parsed) });
  const of = (k: Lane["kind"]) => lanes.filter((l) => l.kind === k);
  const first = (k: Lane["kind"]) => of(k)[0]?.current ?? null;
  return {
    tag: parsed.tag,
    thLevel: parsed.thLevel,
    exportedAt: parsed.exportedAt,
    busyBuilders: of("builder").filter((l) => l.current).length,
    totalBuilders: of("builder").length,
    lab: { busy: first("lab") !== null, finishAt: first("lab")?.finishAt ?? null },
    pet: { busy: first("pet") !== null, finishAt: first("pet")?.finishAt ?? null },
    builderBase: {
      busy: of("bb_builder").filter((l) => l.current).length,
      total: of("bb_builder").length,
    },
    starLab: { busy: first("bb_lab") !== null, finishAt: first("bb_lab")?.finishAt ?? null },
    eventBuilder: { busy: first("goblin") !== null, finishAt: first("goblin")?.finishAt ?? null },
    helpers: of("helper").length,
  };
}
