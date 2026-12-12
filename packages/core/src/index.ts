export const CORE_VERSION = "0.1.0";

export * from "./types";
export { parseExport, laneKindForSection, MAX_EXPORT_BYTES } from "./parse";
export {
  createStaticData,
  staticData,
  unknownName,
  GATE_BUILDING_IDS,
  STAR_LABORATORY_ID,
} from "./staticData";
export type { StaticData, NameResult, UpgradeOption } from "./staticData";
export type { StaticItem, StaticLevel, StaticDataFile, Resource } from "./static/types";
export { normalizeClashKing } from "./static/normalize";
export { buildLanes, builderBaseBuilders, secondsLeft, MAX_HOME_BUILDERS } from "./lanes";
export type { Lane, LaneJob, BuildLanesOptions, BuildLanesResult } from "./lanes";
export { formatLocal, formatDuration, formatCompact, DEFAULT_TIMEZONE } from "./format";
export { isInWindow, type DailyWindow } from "./sleep";
export {
  allQueueOptions,
  queueOptions,
  staleQueueIds,
  awakeAlternatives,
  MAX_QUEUE_PER_LANE,
  type QueueOption,
  type QueueLaneKind,
  type QueuedRef,
} from "./queue";
export {
  canPlanLane,
  scheduleLane,
  visibleLanes,
  dashboardStats,
  DAY_SEC,
  type PlanLane,
  type PlannedItem,
  type Segment,
  type LaneSchedule,
  type DashboardStats,
} from "./schedule";
export { keepSlots, type SlotLane } from "./reconcile";
export * from "./reminders";
export * from "./forecast";
export { reconcile, type ImportDiff } from "./reconcile";
export * from "./coc-profile";

export * from "./equipment";
export * from "./walls";
export * from "./speedups";
export * from "./helpers";
export * from "./progress";
export { findUnknownItems, type UnknownItem } from "./unknown-items";
