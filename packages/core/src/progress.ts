import { equipmentLevels } from "./equipment";
import { GATE_BUILDING_IDS, type StaticData } from "./staticData";
import type { Resource, StaticItem, StaticLevel } from "./static/types";
import type { ItemInstance, ParsedExport, RunningJob, Village } from "./types";

/** Section tabs of the Progress page, in display order. */
export const PROGRESS_SECTIONS = [
  { key: "defenses", label: "Defenses" },
  { key: "guardians", label: "Guardians" },
  { key: "crafted", label: "Crafted Def." },
  { key: "traps", label: "Traps" },
  { key: "army", label: "Army" },
  { key: "resources", label: "Resources" },
  { key: "troops", label: "Troops" },
  { key: "spells", label: "Spells" },
  { key: "dark_troops", label: "Dark Troops" },
  { key: "sieges", label: "Sieges" },
  { key: "squads", label: "Squads" },
  { key: "heroes", label: "Heroes" },
  { key: "equipment", label: "Equipment" },
  { key: "pets", label: "Pets" },
] as const;
export type ProgressSectionKey = (typeof PROGRESS_SECTIONS)[number]["key"];

/** Builder Base section tabs, like Clash Ninja's (Walls has its own tab; Gear Ups aren't in the
 * game data, see docs/BUILDER_BASE.md). */
export const BUILDER_PROGRESS_SECTIONS: readonly { key: ProgressSectionKey; label: string }[] = [
  { key: "defenses", label: "Defenses" },
  { key: "traps", label: "Traps" },
  { key: "army", label: "Army" },
  { key: "resources", label: "Resources" },
  { key: "troops", label: "Troops" },
  { key: "heroes", label: "Heroes" },
];

/** The section tabs of a village. */
export function progressSections(village: Village) {
  return village === "builder" ? BUILDER_PROGRESS_SECTIONS : PROGRESS_SECTIONS;
}

export type CostKey = Resource | "shiny_ore" | "glowy_ore" | "starry_ore";
export type Costs = Partial<Record<CostKey, number>>;

export interface ProgressStep {
  level: number;
  costs: Costs;
  durationSec: number;
}

export interface ProgressRow {
  level: number;
  /** Always 1: every copy gets its own row (kept for totals). */
  count: number;
  /** Set when this copy is upgrading right now. */
  running: { toLevel: number; finishAt: number; progress: number | null } | null;
  /** Levels still to buy after the current (or running) level, up to the Town Hall cap. */
  steps: ProgressStep[];
  /** Supercharge levels (⚡1, ⚡2…) for a building at its max level. The export doesn't say
   * which are done, so all are listed (like Clash Ninja). Empty when none apply. */
  supercharge: ProgressStep[];
}

export interface ProgressGroup {
  itemId: number;
  name: string;
  known: boolean;
  /** Hero for equipment, Crafted Defense for its modules. */
  subgroup: string | null;
  /** Highest level allowed at this Town Hall; null when the game data has no levels. */
  cap: number | null;
  rows: ProgressRow[];
  remaining: { upgrades: number; costs: Costs; durationSec: number };
  /** Supercharge totals, kept apart from regular upgrades. */
  supercharge: { upgrades: number; costs: Costs; durationSec: number };
}

export interface ProgressSection {
  key: ProgressSectionKey;
  label: string;
  groups: ProgressGroup[];
  /** Copies upgrading right now: the number on the section tab. */
  running: number;
  remaining: { upgrades: number; costs: Costs; durationSec: number };
  /** Supercharge totals and how many building types can be supercharged. */
  supercharge: { types: number; upgrades: number; costs: Costs; durationSec: number };
}

/** Building `type` from the static data → section. Builder's Hut sits in Defenses like Clash Ninja;
 * Town Hall, B.O.B's Hut and Helper Hut placement is a choice (docs/OPEN_QUESTIONS.md #41). */
const BUILDING_SECTION: Record<string, ProgressSectionKey> = {
  Defense: "defenses",
  Worker: "defenses",
  "Town Hall": "defenses",
  Army: "army",
  Worker2: "army",
  Helper: "army",
  Resource: "resources",
};
const TROOP_SECTION: Record<string, ProgressSectionKey> = {
  Barracks: "troops",
  "Dark Barracks": "dark_troops",
  "Squad Barracks": "squads",
  Workshop: "sieges",
};
const EXPORT_SECTION: Record<string, ProgressSectionKey> = {
  buildings: "defenses",
  traps: "traps",
  guardians: "guardians",
  units: "troops",
  siege_machines: "sieges",
  spells: "spells",
  heroes: "heroes",
  pets: "pets",
  equipment: "equipment",
};
const CRAFTING_STATION_ID = 1000097;

/** Builder Base `buildings2` by static `type`, with Clash Ninja's placements where they differ:
 * Guard Post in Defenses, B.O.B Control in Army, and the hero altars left to Heroes. */
const BUILDER_BUILDING_SECTION: Record<string, ProgressSectionKey> = {
  Defense: "defenses",
  Worker: "defenses",
  "BB Builder Hall": "defenses",
  Army: "army",
  Resource: "resources",
};
const BUILDER_BUILDING_OVERRIDE: Record<number, ProgressSectionKey | null> = {
  1000051: "defenses", // Guard Post
  1000065: "army", // B.O.B Control
  1000053: null, // Battle Machine altar: the hero is listed in Heroes
  1000080: null, // Battle Copter altar
};
const BUILDER_EXPORT_SECTION: Record<string, ProgressSectionKey> = {
  traps2: "traps",
  units2: "troops",
  heroes2: "heroes",
};
const STAR_LABORATORY_ID = 1000046;

function sectionFor(inst: ItemInstance, item: StaticItem | undefined): ProgressSectionKey | null {
  if (inst.itemId === CRAFTING_STATION_ID) return null;
  const group = item?.group;
  if (group === "Wall") return null; // Walls have their own planner tab.
  if (inst.village === "builder") {
    if (inst.section !== "buildings2") return BUILDER_EXPORT_SECTION[inst.section] ?? null;
    if (inst.itemId in BUILDER_BUILDING_OVERRIDE) return BUILDER_BUILDING_OVERRIDE[inst.itemId]!;
    return (group && BUILDER_BUILDING_SECTION[group]) || "defenses";
  }
  if (inst.section === "buildings" && group) return BUILDING_SECTION[group] ?? "defenses";
  if (inst.section === "units" && group) return TROOP_SECTION[group] ?? "troops";
  return EXPORT_SECTION[inst.section] ?? null;
}

function capAt(levels: StaticLevel[], th: number, gates: Partial<Record<string, number>>) {
  let cap = 0;
  for (const l of levels) {
    if (l.thRequired !== null && l.thRequired > th) continue;
    if (l.requires && l.requires.level > (gates[l.requires.building] ?? 0)) continue;
    cap = Math.max(cap, l.level);
  }
  return cap;
}

function addCosts(into: Costs, add: Costs, times = 1) {
  for (const [k, v] of Object.entries(add) as [CostKey, number][]) {
    if (v) into[k] = (into[k] ?? 0) + v * times;
  }
}

function emptyRemaining() {
  return { upgrades: 0, costs: {} as Costs, durationSec: 0 };
}

/**
 * Village progress per section: every item in the export with its level, the highest level its
 * hall allows (Town Hall, or Builder Hall for the Builder Base), and what is left (costs and
 * time). Pure: `now` is only used for the progress of running upgrades.
 */
export function villageProgress(
  parsed: ParsedExport,
  data: StaticData,
  now: number,
  village: Village = "home",
): ProgressSection[] {
  // Builder Base levels carry their Builder Hall requirement in the same field.
  const th = (village === "builder" ? parsed.bhLevel : parsed.thLevel) ?? 0;
  const gates: Partial<Record<string, number>> = {};
  if (village === "builder") {
    // Builder Base troops are gated by the Star Laboratory, stored under "laboratory".
    gates.laboratory = capAt(data.lookup(STAR_LABORATORY_ID)?.levels ?? [], th, {});
  } else {
    for (const [building, id] of Object.entries(GATE_BUILDING_IDS)) {
      gates[building] = capAt(data.lookup(id)?.levels ?? [], th, {});
    }
  }
  const blacksmithCap = gates.blacksmith ?? 0;

  // Builder Base troops and heroes share one level scale (troops 1–20, heroes 1–35): one unlocked
  // at a later Builder Hall starts high (Hog Glider at 15). The game data numbers each item's
  // levels from 1, so shift them to end at the scale's top, the longest item's level count.
  const topLevel = new Map<string, number>();
  if (village === "builder") {
    for (const inst of parsed.instances) {
      if (inst.section !== "units2" && inst.section !== "heroes2") continue;
      const n = data.lookup(inst.itemId)?.levels.length ?? 0;
      topLevel.set(inst.section, Math.max(topLevel.get(inst.section) ?? 0, n));
    }
  }
  const levelsOf = (inst: ItemInstance, item: StaticItem | undefined): StaticLevel[] => {
    const levels = item?.levels ?? [];
    const top = topLevel.get(inst.section);
    if (!top || levels.length === 0) return levels;
    const shift = top - Math.max(...levels.map((l) => l.level));
    return shift > 0 ? levels.map((l) => ({ ...l, level: l.level + shift })) : levels;
  };

  // Pair running copies with their jobs in export order (two Elixir Storages at L19, …).
  const jobsLeft = new Map<string, RunningJob[]>();
  for (const job of parsed.jobs.filter((j) => j.village === village)) {
    const key = `${job.section}:${job.itemId}:${job.fromLevel}`;
    jobsLeft.set(key, [...(jobsLeft.get(key) ?? []), job]);
  }

  type Draft = {
    group: Omit<ProgressGroup, "rows" | "remaining" | "supercharge">;
    rows: ProgressRow[];
  };
  const drafts = new Map<ProgressSectionKey, Map<string, Draft>>();
  const draftFor = (key: ProgressSectionKey, id: string, make: () => Draft["group"]) => {
    const section = drafts.get(key) ?? new Map<string, Draft>();
    drafts.set(key, section);
    let d = section.get(id);
    if (!d) section.set(id, (d = { group: make(), rows: [] }));
    return d;
  };

  const stepsFor = (levels: StaticLevel[], from: number, cap: number): ProgressStep[] =>
    levels
      .filter((l) => l.level > from && l.level <= cap)
      .sort((a, b) => a.level - b.level)
      .map((l) => ({
        level: l.level,
        costs: l.cost ? { [l.resource]: l.cost } : {},
        durationSec: l.durationSec,
      }));

  const addRow = (
    d: Draft,
    level: number,
    running: ProgressRow["running"],
    steps: ProgressStep[],
    supercharge: ProgressStep[] = [],
  ) => {
    d.rows.push({ level, count: 1, running, steps, supercharge });
  };
  const superchargeFor = (item: StaticItem | undefined, level: number, cap: number | null) => {
    const sc = item?.supercharge;
    if (!sc || cap === null || level < cap || (sc.thRequired !== null && sc.thRequired > th))
      return [];
    return sc.levels.map((l) => ({
      level: l.level,
      costs: l.cost ? { [sc.resource]: l.cost } : {},
      durationSec: l.durationSec,
    }));
  };

  for (const inst of parsed.instances) {
    if (inst.village !== village || inst.level === null) continue;
    const item = data.lookup(inst.itemId);
    const key = sectionFor(inst, item);
    if (!key) continue;

    if (key === "equipment") {
      const table = equipmentLevels(inst.itemId);
      const cap = table
        ? Math.max(
            0,
            ...table.levels.filter((l) => l.blacksmith <= blacksmithCap).map((l) => l.level),
          )
        : null;
      const d = draftFor(key, String(inst.itemId), () => ({
        itemId: inst.itemId,
        name: table?.name ?? data.nameOf(inst.itemId).name,
        known: table !== null,
        subgroup: table?.hero ?? null,
        cap,
      }));
      const steps = (table?.levels ?? [])
        .filter((l) => l.level > inst.level! && cap !== null && l.level <= cap)
        .map((l) => ({
          level: l.level,
          costs: { shiny_ore: l.cost.shiny, glowy_ore: l.cost.glowy, starry_ore: l.cost.starry },
          durationSec: 0,
        }));
      addRow(d, inst.level, null, steps);
      continue;
    }

    const levels = levelsOf(inst, item);
    const cap = levels.length ? capAt(levels, th, gates) : null;
    const d = draftFor(key, String(inst.itemId), () => ({
      itemId: inst.itemId,
      name: data.nameOf(inst.itemId).name,
      known: item !== undefined,
      subgroup: null,
      cap,
    }));
    let running: ProgressRow["running"] = null;
    let from = inst.level;
    if (inst.running) {
      const queue = jobsLeft.get(`${inst.section}:${inst.itemId}:${inst.level}`);
      const job = queue?.shift();
      if (job) {
        const duration = levels.find((l) => l.level === job.toLevel)?.durationSec ?? 0;
        const left = Math.max(0, job.finishAt - now);
        running = {
          toLevel: job.toLevel,
          finishAt: job.finishAt,
          progress:
            duration > 0
              ? Math.min(100, Math.max(0, Math.round((1 - left / duration) * 100)))
              : null,
        };
        from = job.toLevel;
      }
    }
    addRow(
      d,
      inst.level,
      running,
      cap === null ? [] : stepsFor(levels, from, cap),
      running ? [] : superchargeFor(item, inst.level, cap),
    );
  }

  // Crafted Defenses: one group per module, under its defense.
  for (const def of village === "home" ? (parsed.crafted ?? []) : []) {
    const defName = data.nameOf(def.itemId).name;
    for (const m of def.modules) {
      const item = data.lookup(m.itemId);
      const levels = item?.levels ?? [];
      const cap = levels.length ? capAt(levels, th, gates) : null;
      const d = draftFor("crafted", String(m.itemId), () => ({
        itemId: m.itemId,
        name: data.nameOf(m.itemId).name,
        known: item !== undefined,
        subgroup: defName,
        cap,
      }));
      addRow(d, m.level, null, cap === null ? [] : stepsFor(levels, m.level, cap));
    }
  }

  return progressSections(village).map(({ key, label }) => {
    const groups = [...(drafts.get(key)?.values() ?? [])].map(({ group, rows }) => {
      rows.sort(
        (a, b) => Number(b.running !== null) - Number(a.running !== null) || a.level - b.level,
      );
      const remaining = emptyRemaining();
      const supercharge = emptyRemaining();
      for (const r of rows) {
        for (const [into, steps] of [
          [remaining, r.steps],
          [supercharge, r.supercharge],
        ] as const) {
          into.upgrades += steps.length * r.count;
          for (const s of steps) {
            addCosts(into.costs, s.costs, r.count);
            into.durationSec += s.durationSec * r.count;
          }
        }
      }
      return { ...group, rows, remaining, supercharge };
    });
    // Grouped sections stay grouped (by hero / defense); otherwise work left first, then A–Z.
    const workLeft = (g: ProgressGroup) => Number(g.remaining.upgrades === 0);
    groups.sort((a, b) =>
      key === "equipment" || key === "crafted"
        ? Number(a.subgroup === null) - Number(b.subgroup === null) ||
          (a.subgroup ?? "").localeCompare(b.subgroup ?? "") ||
          workLeft(a) - workLeft(b) ||
          (key === "equipment" ? a.name.localeCompare(b.name) : 0)
        : workLeft(a) - workLeft(b) || a.name.localeCompare(b.name),
    );
    const remaining = emptyRemaining();
    const supercharge = { types: 0, ...emptyRemaining() };
    let running = 0;
    for (const g of groups) {
      remaining.upgrades += g.remaining.upgrades;
      addCosts(remaining.costs, g.remaining.costs);
      remaining.durationSec += g.remaining.durationSec;
      running += g.rows.filter((r) => r.running).length;
      if (g.supercharge.upgrades > 0) supercharge.types++;
      supercharge.upgrades += g.supercharge.upgrades;
      addCosts(supercharge.costs, g.supercharge.costs);
      supercharge.durationSec += g.supercharge.durationSec;
    }
    return { key, label, groups, running, remaining, supercharge };
  });
}
