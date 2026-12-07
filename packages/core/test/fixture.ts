import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseExport } from "../src/parse";
import type { ParsedExport } from "../src/types";

export const FIXTURE_PATH = fileURLToPath(
  new URL("../../../tests/fixtures/sample-export.json", import.meta.url),
);
export const fixtureText = readFileSync(FIXTURE_PATH, "utf8");
export const fixtureJson = JSON.parse(fixtureText) as Record<string, unknown>;

export function parsedFixture(): ParsedExport {
  const r = parseExport(fixtureText);
  if (!r.ok) throw new Error(`fixture failed to parse: ${r.error.message}`);
  return r.value;
}
