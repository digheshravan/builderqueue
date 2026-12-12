import { z } from "zod";
import type {
  CraftedDefense,
  HelperState,
  ItemInstance,
  ParsedExport,
  ParseResult,
  RunningJob,
  Village,
} from "./types";

export const MAX_EXPORT_BYTES = 1_000_000;

// Resource budgets for grouped copies, independent of the serialized byte limit.
const MAX_ENTRY_COPIES = 1000;
const MAX_INSTANCES = 10000;

const TOWN_HALL_ID = 1000001;
const CRAFTING_STATION_ID = 1000097;
const BUILDER_HALL_ID = 1000034;
/** Builder's Hut and B.O.B's Hut each house one home builder. */
const BUILDER_HUT_IDS = new Set([1000015, 1000064]);
const WALL_IDS = new Set([1000010, 1000033]); // home walls, Builder Base walls

/** Sections that hold upgradeable entries, with their village and lane kind. */
const SECTIONS: Record<string, { village: Village; lane: RunningJob["laneKind"] }> = {
  buildings: { village: "home", lane: "builder" },
  heroes: { village: "home", lane: "builder" },
  traps: { village: "home", lane: "builder" },
  units: { village: "home", lane: "lab" },
  spells: { village: "home", lane: "lab" },
  siege_machines: { village: "home", lane: "lab" },
  pets: { village: "home", lane: "pet" },
  guardians: { village: "home", lane: null },
  equipment: { village: "home", lane: null },
  buildings2: { village: "builder", lane: "bb_builder" },
  heroes2: { village: "builder", lane: "bb_builder" },
  traps2: { village: "builder", lane: "bb_builder" },
  units2: { village: "builder", lane: "bb_lab" },
};

const int = z.number().int();
const nonNeg = int.nonnegative();

const entrySchema = z.looseObject({
  data: int.positive(),
  lvl: nonNeg.optional(),
  cnt: nonNeg.max(MAX_ENTRY_COPIES).optional(),
  timer: nonNeg.optional(),
  helper_recurrent: z.boolean().optional(),
  helper_timer: nonNeg.optional().catch(undefined),
  extra: z.boolean().optional(),
  gear_up: z.number().optional(),
  helper_cooldown: nonNeg.optional(),
  types: z.array(z.unknown()).optional(),
});
type Entry = z.infer<typeof entrySchema>;
// Crafting Station `types[]`: unknown shapes are dropped rather than failing the import.
const craftedSchema = z
  .array(
    z.looseObject({
      data: int.positive(),
      modules: z.array(z.looseObject({ data: int.positive(), lvl: nonNeg })).catch([]),
    }),
  )
  .catch([]);

const sectionShape = Object.fromEntries(
  [...Object.keys(SECTIONS), "helpers"].map((k) => [k, z.array(entrySchema).optional()]),
);

const exportSchema = z.looseObject({
  tag: z.string().regex(/^#[0-9A-Z]{3,15}$/, "tag must look like #LR829QJQP"),
  timestamp: int.positive(),
  ...sectionShape,
});

/** The lane kind that runs upgrades from an export section; null when none does. */
export function laneKindForSection(section: string): RunningJob["laneKind"] {
  return SECTIONS[section]?.lane ?? null;
}

function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

/**
 * Parses and validates an in-game export. Pure: no clock, no I/O.
 * Accepts the raw pasted string (preferred) or an already-parsed value.
 */
export function parseExport(input: string | unknown): ParseResult {
  let value: unknown = input;
  if (typeof input === "string") {
    if (byteLength(input) > MAX_EXPORT_BYTES) {
      return { ok: false, error: { code: "too_large", message: "Export is larger than 1 MB." } };
    }
    try {
      value = JSON.parse(input);
    } catch {
      return { ok: false, error: { code: "invalid_json", message: "That isn't valid JSON." } };
    }
  } else {
    let serialized: string | undefined;
    try {
      serialized = JSON.stringify(input);
    } catch {
      serialized = undefined;
    }
    if (serialized === undefined) {
      return { ok: false, error: { code: "invalid_json", message: "Export is not JSON data." } };
    }
    if (byteLength(serialized) > MAX_EXPORT_BYTES) {
      return { ok: false, error: { code: "too_large", message: "Export is larger than 1 MB." } };
    }
  }

  const parsed = exportSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "invalid_shape",
        message: "This doesn't look like a Clash of Clans data export.",
        issues: parsed.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
      },
    };
  }
  const data = parsed.data as Record<string, unknown> & { tag: string; timestamp: number };
  let total = 0;
  for (const section of Object.keys(SECTIONS)) {
    for (const entry of (data[section] as Entry[] | undefined) ?? []) {
      total += entry.timer === undefined ? (entry.cnt ?? 1) : 1;
      if (total > MAX_INSTANCES) {
        return {
          ok: false,
          error: { code: "too_large", message: "Export contains too many items." },
        };
      }
    }
  }
  return { ok: true, value: normalize(data) };
}

function normalize(
  data: Record<string, unknown> & { tag: string; timestamp: number },
): ParsedExport {
  const exportedAt = data.timestamp;
  const warnings: string[] = [];
  const jobs: RunningJob[] = [];
  const instances: ItemInstance[] = [];
  const indexCounter = new Map<string, number>();
  let thLevel: number | null = null;
  let bhLevel: number | null = null;
  let hutCount = 0;

  const nextIndex = (section: string, id: number) => {
    const key = `${section}:${id}`;
    const i = indexCounter.get(key) ?? 0;
    indexCounter.set(key, i + 1);
    return i;
  };

  for (const [section, meta] of Object.entries(SECTIONS)) {
    const entries = (data[section] as Entry[] | undefined) ?? [];
    for (const e of entries) {
      const level = e.lvl ?? null;
      if (section === "buildings" && e.data === TOWN_HALL_ID && level !== null) {
        thLevel = Math.max(thLevel ?? 0, level);
      }
      if (section === "buildings2" && e.data === BUILDER_HALL_ID && level !== null) {
        bhLevel = Math.max(bhLevel ?? 0, level);
      }
      if (section === "buildings" && BUILDER_HUT_IDS.has(e.data)) {
        hutCount += e.timer !== undefined ? 1 : (e.cnt ?? 1);
      }

      if (e.timer !== undefined) {
        instances.push({
          section,
          village: meta.village,
          itemId: e.data,
          level,
          index: nextIndex(section, e.data),
          running: true,
          gearUp: Boolean(e.gear_up),
        });
        if (level === null) {
          warnings.push(`Timer without level on ${section} ${e.data}; ignored for lanes.`);
          continue;
        }
        if (WALL_IDS.has(e.data)) {
          warnings.push(`Wall timer on ${section} ${e.data} ignored (walls have no lanes).`);
          continue;
        }
        if (meta.lane === null) {
          warnings.push(`Timer in unmapped section ${section} (ID ${e.data}); no lane assigned.`);
        }
        jobs.push({
          section,
          // A home builder job flagged `extra` runs on the event (goblin) builder, not a hut.
          laneKind: meta.lane === "builder" && e.extra === true ? "goblin" : meta.lane,
          village: meta.village,
          itemId: e.data,
          fromLevel: level,
          toLevel: level + 1,
          timerSec: e.timer,
          finishAt: exportedAt + e.timer,
          ...(e.helper_timer !== undefined ? { helperTimerSec: e.helper_timer } : {}),
          flags: { helperRecurrent: e.helper_recurrent === true, extra: e.extra === true },
        });
        continue;
      }

      const count = e.cnt ?? 1;
      for (let i = 0; i < count; i++) {
        instances.push({
          section,
          village: meta.village,
          itemId: e.data,
          level,
          index: nextIndex(section, e.data),
          running: false,
          gearUp: Boolean(e.gear_up),
        });
      }
    }
  }

  if (thLevel === null) warnings.push("No Town Hall (ID 1000001) found in buildings.");

  const helpers: HelperState[] = ((data.helpers as Entry[] | undefined) ?? []).map((h) => ({
    itemId: h.data,
    level: h.lvl ?? 0,
    cooldownSec: h.helper_cooldown ?? null,
    readyAt: exportedAt + (h.helper_cooldown ?? 0),
  }));

  const station = ((data.buildings as Entry[] | undefined) ?? []).find(
    (e) => e.data === CRAFTING_STATION_ID && e.types !== undefined,
  );
  const crafted: CraftedDefense[] = craftedSchema.parse(station?.types ?? []).map((t) => ({
    itemId: t.data,
    modules: t.modules.map((m) => ({ itemId: m.data, level: m.lvl })),
  }));

  return {
    tag: data.tag,
    exportedAt,
    thLevel,
    bhLevel,
    hutCount,
    jobs,
    instances,
    helpers,
    crafted,
    warnings,
  };
}
