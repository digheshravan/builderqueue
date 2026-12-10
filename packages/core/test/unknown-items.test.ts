import { expect, test } from "vitest";
import fixture from "../../../tests/fixtures/sample-export.json";
import rawStatic from "../data/static.json";
import {
  createStaticData,
  findUnknownItems,
  parseExport,
  staticData,
  type StaticDataFile,
} from "../src";

function parse(input: unknown) {
  const result = parseExport(input);
  if (!result.ok) throw new Error("fixture should parse");
  return result.value;
}

test("sample export: only the two new equipment IDs are unknown, cosmetics are ignored", () => {
  // The fixture also has ~60 deco/obstacle IDs missing from static data; those aren't parsed.
  // The list shrinks when a data sync names these two (OPEN_QUESTIONS #16), but never grows.
  expect([
    { itemId: 90000062, section: "equipment" },
    { itemId: 90000063, section: "equipment" },
  ]).toEqual(expect.arrayContaining(findUnknownItems(parse(fixture), staticData)));
});

test("one entry per section and ID, however many copies", () => {
  const file = rawStatic as unknown as StaticDataFile;
  const items = { ...file.items };
  delete items["1000004"]; // Gold Mine: 7 copies in the fixture
  const unknown = findUnknownItems(parse(fixture), createStaticData({ ...file, items }));
  expect(unknown.filter((u) => u.itemId === 1000004)).toEqual([
    { itemId: 1000004, section: "buildings" },
  ]);
});

test("helpers and running jobs are checked too", () => {
  const parsed = parse({
    tag: "#TEST123",
    timestamp: 1765000000,
    buildings: [
      { data: 1000001, lvl: 17 },
      { data: 1999999, lvl: 2, timer: 3600 },
    ],
    helpers: [{ data: 93999999, lvl: 1 }],
  });
  expect(findUnknownItems(parsed, staticData)).toEqual([
    { itemId: 1999999, section: "buildings" },
    { itemId: 93999999, section: "helpers" },
  ]);
});

test("everything known gives an empty list", () => {
  const parsed = parse({
    tag: "#TEST123",
    timestamp: 1765000000,
    buildings: [{ data: 1000001, lvl: 17 }],
  });
  expect(findUnknownItems(parsed, staticData)).toEqual([]);
});
