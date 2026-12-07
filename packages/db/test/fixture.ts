import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseExport, type ParsedExport } from "@builderqueue/core";

export const fixtureText = readFileSync(
  fileURLToPath(new URL("../../../tests/fixtures/sample-export.json", import.meta.url)),
  "utf8",
);

export function parsedFixture(): ParsedExport {
  const r = parseExport(fixtureText);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}
