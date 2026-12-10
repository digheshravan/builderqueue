/**
 * pnpm data:diff — prints a Markdown summary of what changed between two copies of the synced
 * data files. The data-sync workflow uses it as the pull request body.
 *
 *   tsx scripts/data-diff.ts --static <old.json> <new.json> [--equipment <old.json> <new.json>]
 */
import { readFileSync } from "node:fs";
import type { StaticDataFile } from "../packages/core/src/static/types";
import {
  diffEquipment,
  diffStatic,
  renderEquipmentDiff,
  renderStaticDiff,
  type EquipmentFile,
} from "./data-diff-lib";

const read = <T>(path: string) => JSON.parse(readFileSync(path, "utf8")) as T;

function pair(flag: string): [string, string] | null {
  const i = process.argv.indexOf(flag);
  if (i === -1) return null;
  const [a, b] = process.argv.slice(i + 1, i + 3);
  if (!a || !b) throw new Error(`${flag} needs <old> <new>`);
  return [a, b];
}

const out: string[] = [];
const s = pair("--static");
if (s) {
  const [a, b] = [read<StaticDataFile>(s[0]), read<StaticDataFile>(s[1])];
  out.push(renderStaticDiff(diffStatic(a, b), a, b));
}
const e = pair("--equipment");
if (e) {
  const [a, b] = [read<EquipmentFile>(e[0]), read<EquipmentFile>(e[1])];
  out.push(renderEquipmentDiff(diffEquipment(a, b), a, b));
}
if (!out.length) {
  console.error("Usage: data-diff --static <old> <new> [--equipment <old> <new>]");
  process.exit(2);
}
console.log(out.join("\n"));
