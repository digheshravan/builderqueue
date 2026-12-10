import { staticData } from "@builderqueue/core";
import { afterEach, expect, test } from "vitest";
import { researchArtwork } from "../src/app/dashboard/research-art-catalog";
import { equipmentArtPath, upgradeArtwork } from "../src/app/dashboard/upgrade-art";

const catalog = researchArtwork as Record<number, string | undefined>;
const RAGE_VIAL = 90000001;
const savedRage = catalog[RAGE_VIAL];
afterEach(() => {
  catalog[RAGE_VIAL] = savedRage;
});

test("the derived slug reproduces every indexed equipment icon", () => {
  const entries = Object.entries(researchArtwork).filter(([, p]) => p?.startsWith("equipment/"));
  expect(entries.length).toBeGreaterThan(40);
  for (const [id, path] of entries)
    expect(equipmentArtPath(staticData.lookup(Number(id))!.name)).toBe(path);
});

test("slugs handle punctuation and accents", () => {
  expect(equipmentArtPath("Hog Rider Puppet")).toBe("equipment/hog_rider_puppet.webp");
  expect(equipmentArtPath("Cake-A-Pult's Crème")).toBe("equipment/cake_a_pult_s_creme.webp");
});

test("equipment named by a data sync but not in the catalog still gets art", () => {
  delete catalog[RAGE_VIAL];
  expect(upgradeArtwork("home", RAGE_VIAL, 5)).toEqual({
    src: "https://assets.clashk.ing/equipment/rage_vial.webp",
    kind: "portrait",
  });
});

test("unknown IDs get no art (the placeholder), never a guessed name", () => {
  expect(staticData.lookup(90009999)).toBeUndefined();
  expect(upgradeArtwork("home", 90009999, 1)).toBeNull();
});
