/**
 * pnpm data:sync — downloads ClashKingAssets static data and writes the normalised
 * packages/core/data/static.json. Network I/O lives here, never in packages/core.
 *
 * Pinned for reproducibility: by default it re-syncs the commit recorded in the committed
 * static.json (so a local run never rolls back a newer synced file). Override with
 * STATIC_COMMIT=<sha|branch>, e.g. STATIC_COMMIT=main; the branch is resolved to its SHA.
 * The file is rewritten only when the normalised items change.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";
import { normalizeClashKing } from "../packages/core/src/static/normalize";
import type { StaticDataFile } from "../packages/core/src/static/types";
import { resolveCommit } from "./github-ref";

const REPO = "ClashKingInc/ClashKingAssets";
const PATH = "assets/static_data.json";
const FALLBACK_COMMIT = "6da8ce864afe2b4510d3342e1c7374e48d7f5a49";
const OUT = fileURLToPath(new URL("../packages/core/data/static.json", import.meta.url));

async function main() {
  const current = existsSync(OUT)
    ? (JSON.parse(readFileSync(OUT, "utf8")) as StaticDataFile)
    : null;
  const commit = await resolveCommit(
    REPO,
    process.env.STATIC_COMMIT || current?.source.commit || FALLBACK_COMMIT,
  );
  const url = `https://raw.githubusercontent.com/${REPO}/${commit}/${PATH}`;
  const res = await fetch(url, { headers: { "User-Agent": "builderqueue-data-sync" } });
  if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${url}`);
  const raw = (await res.json()) as Record<string, unknown>;
  const items = normalizeClashKing(raw);
  if (current && isDeepStrictEqual(current.items, items)) {
    console.log(`No item changes at ${REPO}@${commit.slice(0, 7)}; ${OUT} left as is.`);
    return;
  }

  const file: StaticDataFile = {
    source: {
      name: "ClashKingAssets",
      repo: `https://github.com/${REPO}`,
      path: PATH,
      commit,
      license: "GPL-3.0",
    },
    version: commit.slice(0, 7),
    fetchedAt: new Date().toISOString(),
    items,
  };
  writeFileSync(OUT, JSON.stringify(file) + "\n");
  console.log(
    `Wrote ${Object.keys(items).length} items to ${OUT} (source ${REPO}@${file.version})`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
