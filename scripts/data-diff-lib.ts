/**
 * Pure comparison of two synced data files, used by the scheduled data-sync workflow to write
 * its pull request body. No I/O here: scripts/data-diff.ts reads the files.
 */
import type {
  Resource,
  StaticDataFile as CoreFile,
  StaticItem as CoreItem,
  StaticLevel,
} from "../packages/core/src/static/types";

/** Core's item, with the optional fields newer syncs add declared here too, so the diff
 * reads files written before and after they were introduced. */
type StaticItem = CoreItem & {
  parentId?: number;
  supercharge?: {
    resource: Resource;
    thRequired: number | null;
    levels: { level: number; cost: number; durationSec: number }[];
  };
};
type StaticDataFile = Omit<CoreFile, "items"> & { items: Record<string, StaticItem> };

export interface EquipmentFile {
  source: string;
  revision: string;
  gameBuild: string;
  items: { id: number | null; name: string; hero: string; rarity: string; table: number }[];
  /** Per level: [blacksmith level, shiny, glowy, starry]. */
  tables: number[][][];
}

/** Max rows per list in the summary, so a big update still gives a readable PR. */
const LIMIT = 25;

const label = (item: Pick<StaticItem, "id" | "name">) => `${item.name} (${item.id})`;
const maxLevel = (item: StaticItem) => item.levels.reduce((m, l) => Math.max(m, l.level), 0);

function fmtNumber(n: number) {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function fmtDuration(sec: number) {
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`].filter(Boolean).join(" ") || `${sec}s`;
}

function list(title: string, rows: string[]): string[] {
  if (rows.length === 0) return [];
  const shown = rows.slice(0, LIMIT).map((r) => `- ${r}`);
  if (rows.length > LIMIT) shown.push(`- …and ${rows.length - LIMIT} more`);
  return [`### ${title} (${rows.length})`, "", ...shown, ""];
}

const gate = (r: StaticLevel["requires"]) => (r ? `${r.building} ${r.level}` : "–");

/** Changes to a level that exists in both files, as short phrases ("cost 9M gold → 8M gold"). */
function levelChanges(a: StaticLevel, b: StaticLevel): string[] {
  const out: string[] = [];
  if (a.cost !== b.cost || a.resource !== b.resource)
    out.push(`cost ${fmtNumber(a.cost)} ${a.resource} → ${fmtNumber(b.cost)} ${b.resource}`);
  if (a.durationSec !== b.durationSec)
    out.push(`time ${fmtDuration(a.durationSec)} → ${fmtDuration(b.durationSec)}`);
  if (a.thRequired !== b.thRequired) out.push(`TH ${a.thRequired ?? "–"} → ${b.thRequired ?? "–"}`);
  if (gate(a.requires) !== gate(b.requires))
    out.push(`requires ${gate(a.requires)} → ${gate(b.requires)}`);
  return out;
}

export interface StaticDiff {
  added: StaticItem[];
  removed: StaticItem[];
  renamed: { before: StaticItem; after: StaticItem }[];
  maxLevel: { item: StaticItem; before: number; after: number }[];
  /** Levels present in both files whose cost, time or gates changed. */
  levels: { item: StaticItem; level: number; changes: string[] }[];
  supercharge: { item: StaticItem; change: string }[];
}

export function diffStatic(before: StaticDataFile, after: StaticDataFile): StaticDiff {
  const diff: StaticDiff = {
    added: [],
    removed: [],
    renamed: [],
    maxLevel: [],
    levels: [],
    supercharge: [],
  };
  const ids = [...new Set([...Object.keys(before.items), ...Object.keys(after.items)])].sort(
    (x, y) => Number(x) - Number(y),
  );
  for (const id of ids) {
    const a = before.items[id];
    const b = after.items[id];
    if (!a) {
      if (!b) continue;
      diff.added.push(b);
      if (b.supercharge)
        diff.supercharge.push({
          item: b,
          change: `new item, ${b.supercharge.levels.length} levels`,
        });
      continue;
    }
    if (!b) {
      diff.removed.push(a);
      continue;
    }
    if (a.name !== b.name) diff.renamed.push({ before: a, after: b });
    const [ma, mb] = [maxLevel(a), maxLevel(b)];
    if (ma !== mb) diff.maxLevel.push({ item: b, before: ma, after: mb });
    for (const lb of b.levels) {
      const la = a.levels.find((l) => l.level === lb.level);
      const changes = la ? levelChanges(la, lb) : [];
      if (changes.length) diff.levels.push({ item: b, level: lb.level, changes });
    }
    const [sa, sb] = [a.supercharge, b.supercharge];
    if (!sa && sb) diff.supercharge.push({ item: b, change: `new, ${sb.levels.length} levels` });
    else if (sa && !sb) diff.supercharge.push({ item: b, change: "removed" });
    else if (sa && sb && JSON.stringify(sa) !== JSON.stringify(sb))
      diff.supercharge.push({
        item: b,
        change:
          sa.levels.length !== sb.levels.length
            ? `levels ${sa.levels.length} → ${sb.levels.length}`
            : "costs, times or TH changed",
      });
  }
  return diff;
}

export function staticDiffIsEmpty(d: StaticDiff): boolean {
  return Object.values(d).every((rows) => rows.length === 0);
}

const CRAFTED = new Set(["crafted_defenses", "crafted_modules"]);

export function renderStaticDiff(
  d: StaticDiff,
  before: StaticDataFile,
  after: StaticDataFile,
): string {
  const lines = [`## Static game data (ClashKingAssets ${before.version} → ${after.version})`, ""];
  if (staticDiffIsEmpty(d)) return [...lines, "No item changes.", ""].join("\n");
  // One row per item, so a rebalanced building doesn't flood the list.
  const perItem = new Map<number, { item: StaticItem; rows: string[] }>();
  for (const row of d.levels) {
    const entry = perItem.get(row.item.id) ?? { item: row.item, rows: [] };
    entry.rows.push(`L${row.level} ${row.changes.join(", ")}`);
    perItem.set(row.item.id, entry);
  }
  const added = (i: StaticItem) =>
    `${label(i)}, ${i.category}${i.parentId ? ` of ${i.parentId}` : ""}${
      i.levels.length ? `, max L${maxLevel(i)}` : ""
    }`;
  lines.push(
    ...list("New items", d.added.filter((i) => !CRAFTED.has(i.category)).map(added)),
    ...list(
      "New crafted defenses and modules",
      d.added.filter((i) => CRAFTED.has(i.category)).map(added),
    ),
    ...list("Removed items", d.removed.map(label)),
    ...list(
      "Renamed",
      d.renamed.map((r) => `${r.after.id}: ${r.before.name} → ${r.after.name}`),
    ),
    ...list(
      "Max level changed",
      d.maxLevel.map((r) => `${label(r.item)}: L${r.before} → L${r.after}`),
    ),
    ...list(
      "Costs, times or requirements changed",
      [...perItem.values()].map(
        (e) =>
          `${label(e.item)}: ${e.rows.slice(0, 3).join("; ")}${
            e.rows.length > 3 ? `; +${e.rows.length - 3} more levels` : ""
          }`,
      ),
    ),
    ...list(
      "Supercharges",
      d.supercharge.map((r) => `${label(r.item)}: ${r.change}`),
    ),
  );
  return lines.join("\n");
}

type EquipmentItem = EquipmentFile["items"][number];

export interface EquipmentDiff {
  added: EquipmentItem[];
  removed: EquipmentItem[];
  /** Equipment whose game ID was matched (or lost) through the static data names. */
  idChanged: { name: string; before: number | null; after: number | null }[];
  tableChanged: { item: EquipmentItem; before: number; after: number }[];
  gameBuild: [string, string] | null;
}

export function diffEquipment(before: EquipmentFile, after: EquipmentFile): EquipmentDiff {
  const old = new Map(before.items.map((i) => [i.name, i]));
  const now = new Set(after.items.map((i) => i.name));
  const diff: EquipmentDiff = {
    added: after.items.filter((i) => !old.has(i.name)),
    removed: before.items.filter((i) => !now.has(i.name)),
    idChanged: [],
    tableChanged: [],
    gameBuild: before.gameBuild !== after.gameBuild ? [before.gameBuild, after.gameBuild] : null,
  };
  for (const b of after.items) {
    const a = old.get(b.name);
    if (!a) continue;
    if (a.id !== b.id) diff.idChanged.push({ name: b.name, before: a.id, after: b.id });
    const ta = before.tables[a.table] ?? [];
    const tb = after.tables[b.table] ?? [];
    if (JSON.stringify(ta) !== JSON.stringify(tb))
      diff.tableChanged.push({ item: b, before: ta.length, after: tb.length });
  }
  return diff;
}

export function equipmentDiffIsEmpty(d: EquipmentDiff): boolean {
  return (
    d.gameBuild === null &&
    [d.added, d.removed, d.idChanged, d.tableChanged].every((rows) => rows.length === 0)
  );
}

export function renderEquipmentDiff(
  d: EquipmentDiff,
  before: EquipmentFile,
  after: EquipmentFile,
): string {
  const lines = [
    `## Equipment ore costs (clash-of-clans-data ${before.revision.slice(0, 7)} → ${after.revision.slice(0, 7)})`,
    "",
  ];
  if (equipmentDiffIsEmpty(d)) return [...lines, "No equipment changes.", ""].join("\n");
  if (d.gameBuild) lines.push(`Game build ${d.gameBuild[0]} → ${d.gameBuild[1]}.`, "");
  const name = (i: { name: string; id: number | null }) =>
    i.id === null ? `${i.name} (no game ID in static data yet)` : `${i.name} (${i.id})`;
  lines.push(
    ...list(
      "New equipment",
      d.added.map((i) => `${name(i)}, ${i.hero}, ${i.rarity}`),
    ),
    ...list("Removed equipment", d.removed.map(name)),
    ...list(
      "Game ID matched or lost",
      d.idChanged.map((r) => `${r.name}: ${r.before ?? "none"} → ${r.after ?? "none"}`),
    ),
    ...list(
      "Levels or ore costs changed",
      d.tableChanged.map(
        (r) =>
          `${name(r.item)}: ${r.before === r.after ? "ore costs changed" : `max L${r.before} → L${r.after}`}`,
      ),
    ),
  );
  return lines.join("\n");
}
