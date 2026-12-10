import type { StaticData } from "./staticData";
import type { ParsedExport } from "./types";

/** An ID the export uses that the synced static data doesn't know yet (CLAUDE.md rule 4). */
export interface UnknownItem {
  itemId: number;
  /** Export section it was found in, e.g. `equipment`, or `crafted` for Crafting Station parts. */
  section: string;
}

type CraftedPart = { itemId: number; modules?: { itemId: number }[] };

/**
 * Upgradeable IDs in a parsed export that are missing from static data, one entry per
 * (section, ID), sorted. Cosmetic sections (decos, obstacles, sceneries…) are never parsed,
 * so they never show up here.
 */
export function findUnknownItems(parsed: ParsedExport, data: StaticData): UnknownItem[] {
  const found = new Map<string, UnknownItem>();
  const check = (section: string, itemId: number) => {
    if (!data.lookup(itemId)) found.set(`${section}:${itemId}`, { itemId, section });
  };
  for (const i of parsed.instances) check(i.section, i.itemId);
  for (const j of parsed.jobs) check(j.section, j.itemId);
  for (const h of parsed.helpers) check("helpers", h.itemId);
  // Crafted Defenses are optional on ParsedExport (absent in hand-built exports).
  const crafted = (parsed as { crafted?: CraftedPart[] }).crafted ?? [];
  for (const c of crafted) {
    check("crafted", c.itemId);
    for (const m of c.modules ?? []) check("crafted", m.itemId);
  }
  return [...found.values()].sort(
    (a, b) => a.section.localeCompare(b.section) || a.itemId - b.itemId,
  );
}
