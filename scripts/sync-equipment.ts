/**
 * pnpm data:sync-equipment — refreshes packages/core/data/equipment.json (ore costs) from
 * GoblinsFarm/clash-of-clans-data. Run after `pnpm data:sync`: game IDs are matched by name
 * against static.json.
 *
 * By default it re-syncs the revision recorded in the committed equipment.json. Override with
 * EQUIPMENT_REVISION=<sha|branch|HEAD> (HEAD = the repo's default branch). Pass a local file
 * path as the first argument to sync from a downloaded copy. The file is rewritten only when
 * items or cost tables change.
 */
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import { resolveCommit } from "./github-ref";

const REPO = "GoblinsFarm/clash-of-clans-data";
const FALLBACK_REVISION = "25ebfb777bf7aab497fc23873bc3fc2298f4cc39";
const source = `https://github.com/${REPO}`;
const output = new URL("../packages/core/data/equipment.json", import.meta.url);
const ores = ["Shiny Ore", "Glowy Ore", "Starry Ore"] as const;

interface SourceEquipment {
  name: string;
  facts: { Hero: string; Rarity: string; "Max level": string };
  tables: {
    records: {
      level: number;
      blacksmith: number;
      upgrade_cost:
        | null
        | string
        | {
            amount: number;
            resource: string;
          };
    }[];
  }[];
}

function readPrice(value: SourceEquipment["tables"][number]["records"][number]["upgrade_cost"]) {
  const parts =
    typeof value === "string"
      ? value.split(" + ").map((part) => {
          const match = /^([\d,]+) (Shiny Ore|Glowy Ore|Starry Ore)$/.exec(part);
          if (!match) throw new Error(`Invalid ore price: ${part}`);
          return { amount: Number(match[1]?.replaceAll(",", "")), resource: match[2] };
        })
      : value
        ? [value]
        : [];
  for (const part of parts) {
    if (
      !ores.some((ore) => ore === part.resource) ||
      !Number.isSafeInteger(part.amount) ||
      part.amount < 0
    ) {
      throw new Error("Invalid ore price component");
    }
  }
  return ores.map((ore) => parts.find((part) => part.resource === ore)?.amount ?? 0);
}

async function main() {
  const localSource = process.argv[2];
  const current = existsSync(output)
    ? (JSON.parse(await readFile(output, "utf8")) as {
        revision: string;
        items: unknown;
        tables: unknown;
      })
    : null;
  const revision = await resolveCommit(
    REPO,
    process.env.EQUIPMENT_REVISION || current?.revision || FALLBACK_REVISION,
  );
  const url = `https://raw.githubusercontent.com/${REPO}/${revision}/data/equipment.json`;
  const response = localSource
    ? null
    : await fetch(url, { headers: { "User-Agent": "builderqueue-data-sync" } });
  if (response && !response.ok) throw new Error(`Equipment data fetch failed: ${response.status}`);
  const data = (
    response ? await response.json() : JSON.parse(await readFile(localSource!, "utf8"))
  ) as {
    game_build: string;
    entries: SourceEquipment[];
  };
  const staticFile = JSON.parse(
    await readFile(new URL("../packages/core/data/static.json", import.meta.url), "utf8"),
  ) as {
    items: Record<string, { id: number; name: string; category: string }>;
  };
  const ids = new Map(
    Object.values(staticFile.items)
      .filter((item) => item.category === "equipment")
      .map((item) => [item.name, item.id]),
  );
  const tables: number[][][] = [];
  const items = data.entries.map((entry) => {
    const levels = entry.tables[0]?.records.map((row) => [
      row.blacksmith,
      ...readPrice(row.upgrade_cost),
    ]);
    if (
      !levels?.length ||
      levels.length !== Number(entry.facts["Max level"]) ||
      !entry.tables[0]?.records.every(
        (row, index) =>
          row.level === index + 1 &&
          Number.isSafeInteger(row.blacksmith) &&
          row.blacksmith >= 1 &&
          (index === 0 || row.upgrade_cost !== null),
      )
    ) {
      throw new Error(`Invalid level table for ${entry.name}`);
    }
    let table = tables.findIndex((value) => JSON.stringify(value) === JSON.stringify(levels));
    if (table === -1) {
      table = tables.length;
      tables.push(levels);
    }
    return {
      id: ids.get(entry.name) ?? null,
      name: entry.name,
      hero: entry.facts.Hero,
      rarity: entry.facts.Rarity,
      table,
    };
  });
  const verifiedIds = new Set(items.flatMap((item) => (item.id === null ? [] : [item.id])));
  if (verifiedIds.size < 40) throw new Error("Insufficient matching game IDs");
  if (
    current &&
    isDeepStrictEqual(current.items, items) &&
    isDeepStrictEqual(current.tables, tables)
  ) {
    console.log(`No equipment changes at ${REPO}@${revision.slice(0, 7)}; file left as is.`);
    return;
  }
  await writeFile(
    output,
    JSON.stringify({ source, revision, gameBuild: data.game_build, items, tables }) + "\n",
  );
  console.log(`Synced ${verifiedIds.size} equipment IDs across ${tables.length} cost tables.`);
}

void main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
