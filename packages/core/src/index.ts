export const CORE_VERSION = "0.1.0";

export * from "./types";
export { parseExport, MAX_EXPORT_BYTES } from "./parse";
export { createStaticData, staticData, unknownName } from "./staticData";
export type { StaticData, NameResult, UpgradeOption } from "./staticData";
export type { StaticItem, StaticLevel, StaticDataFile, Resource } from "./static/types";
export { normalizeClashKing } from "./static/normalize";
export { buildLanes, secondsLeft } from "./lanes";
export type { Lane, LaneJob, BuildLanesOptions, BuildLanesResult } from "./lanes";
export { formatLocal, formatDuration, DEFAULT_TIMEZONE } from "./format";
