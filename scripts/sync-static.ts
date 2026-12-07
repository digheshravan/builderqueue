/**
 * pnpm data:sync — downloads ClashKingAssets static data and writes the normalised
 * packages/core/data/static.json. Network I/O lives here, never in packages/core.
 *
 * Pinned to a commit for reproducibility. Override with STATIC_COMMIT=<sha|main>.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { normalizeClashKing } from "../packages/core/src/static/normalize";
import type { StaticDataFile } from "../packages/core/src/static/types";

const REPO = "ClashKingInc/ClashKingAssets";
const PATH = "assets/static_data.json";
const PINNED_COMMIT = "6da8ce864afe2b4510d3342e1c7374e48d7f5a49";
const commit = process.env.STATIC_COMMIT ?? PINNED_COMMIT;
const OUT = fileURLToPath(new URL("../packages/core/data/static.json", import.meta.url));

async function main() {
  const url = `https://raw.githubusercontent.com/${REPO}/${commit}/${PATH}`;
  const res = await fetch(url, { headers: { "User-Agent": "builderqueue-data-sync" } });
  if (!res.ok) throw new Error(`Fetch failed ${res.status} for ${url}`);
  const raw = (await res.json()) as Record<string, unknown>;
  const items = normalizeClashKing(raw);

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
