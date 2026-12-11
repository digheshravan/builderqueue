/** `goblin` is the temporary event builder: a home job the export flags `extra: true`. */
export type LaneKind = "builder" | "goblin" | "lab" | "pet" | "bb_builder" | "bb_lab" | "helper";
export type Village = "home" | "builder";

export interface JobFlags {
  helperRecurrent: boolean;
  /** Meaning unconfirmed, see docs/OPEN_QUESTIONS.md #2. */
  extra: boolean;
}

/** A running upgrade from the export. Times are UTC epoch seconds. */
export interface RunningJob {
  section: string;
  /** null when the section has no lane mapping (kept, plus a warning). */
  laneKind: Exclude<LaneKind, "helper"> | null;
  village: Village;
  itemId: number;
  fromLevel: number;
  toLevel: number;
  timerSec: number;
  finishAt: number;
  /** Seconds remaining in a helper shift, when the export includes it. */
  helperTimerSec?: number;
  flags: JobFlags;
}

/** One physical copy of an item. Grouped `cnt` entries are expanded. */
export interface ItemInstance {
  section: string;
  village: Village;
  itemId: number;
  /** null for entries without a level (e.g. the Crafting Station 1000097). */
  level: number | null;
  /** 0-based index among instances with the same (section, itemId), in export order. */
  index: number;
  running: boolean;
  gearUp: boolean;
}

export interface HelperState {
  itemId: number;
  level: number;
  /** null when the export has no helper_cooldown (see OPEN_QUESTIONS #4). */
  cooldownSec: number | null;
  readyAt: number;
}

/** A Crafted Defense on the Crafting Station (1000097) with its module levels. */
export interface CraftedDefense {
  itemId: number;
  modules: { itemId: number; level: number }[];
}

export interface ParsedExport {
  tag: string;
  exportedAt: number;
  thLevel: number | null;
  /** Builder Hall level (1000034 in buildings2); gates Builder Base upgrades. */
  bhLevel: number | null;
  hutCount: number;
  jobs: RunningJob[];
  instances: ItemInstance[];
  helpers: HelperState[];
  /** Crafted Defenses from the Crafting Station; absent in hand-built test exports. */
  crafted?: CraftedDefense[];
  warnings: string[];
}

export type ParseErrorCode = "too_large" | "invalid_json" | "invalid_shape";

export type ParseResult =
  | { ok: true; value: ParsedExport }
  | { ok: false; error: { code: ParseErrorCode; message: string; issues?: string[] } };
