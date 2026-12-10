import { staticData, type Village } from "@builderqueue/core";
import { hallArtwork } from "./hall-art";
import { researchArtwork } from "./research-art-catalog";
import { fanKitBuildings, indexedBuildings } from "./upgrade-art-catalog";

const assetHost = "https://assets.clashk.ing";
const heroPortraits: Readonly<Partial<Record<number, string>>> = {
  28000000: "barbarian_king",
  28000001: "archer_queen",
  28000002: "grand_warden",
  28000003: "battle_machine",
  28000004: "royal_champion",
  28000005: "battle_copter",
  28000006: "minion_prince",
  28000007: "dragon_duke",
};

export function heroArtworkByName(name: string): UpgradeArt | null {
  const id = Object.keys(heroPortraits)
    .map(Number)
    .find((key) => staticData.lookup(key)?.name === name);
  const portrait = id === undefined ? undefined : heroPortraits[id];
  return portrait
    ? { src: `${assetHost}/heroes/${portrait}/portrait.webp`, kind: "portrait" }
    : null;
}

/**
 * ClashKing's equipment icon path, derived from the synced name ("Rage Vial" →
 * `equipment/rage_vial.webp`). Matches every indexed catalog entry, so equipment named by a
 * data sync gets art with no catalog edit. Unknown IDs have no name, so no art (placeholder).
 */
export function equipmentArtPath(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
  return `equipment/${slug}.webp`;
}

// Insets exclude only measured transparent margins in the published PNGs.
const fanKitInsets: Readonly<Partial<Record<string, string>>> = {
  NU4QCrKcMrEkjUT69DQQ: "37% 29% 19% 26%",
  jdWRkkBZu95t4S5U69dh: "32% 24% 22% 25%",
  "4WxVkcmQ7n5WCoTta3of": "34% 23% 20% 26%",
  eQRpqDMbXZUNVMK8y5w7: "34% 26% 19% 23%",
  Hc2VepbAQpoed6N4SUPs: "33% 24% 18% 21%",
  "7w5BmTCgQVjgt7x7Kfvn": "22% 23% 17% 22%",
  GZDH6bQXWoHmyqQUKQeD: "26% 23% 25% 19%",
  "5MtPxDaRxmREhFRrxGyk": "24% 19% 24% 22%",
  hg8fUAbfoMHpVJEQSFx5: "28% 17% 22% 15%",
  Dt5gsMy2yj2GjTfPe5Zp: "43% 35% 27% 33%",
  oJp4KmqrgmXWh2QXW8Xi: "6% 15% 10% 15%",
  sNuFGRdfpivK651Z6kY1: "39% 38% 17% 35%",
  awtSwbSFUMJaP2yTpDWP: "42% 36% 27% 35%",
  afvUasp6KLfpn2A6QnPU: "42% 36% 26% 34%",
};

export type UpgradeArt = {
  src: string;
  kind: "level" | "shared" | "portrait";
  inset?: string;
};

export function upgradeArtwork(
  village: Village,
  itemId: number,
  level: number | null,
): UpgradeArt | null {
  const item = staticData.lookup(itemId);
  if (level === null || level < 1 || item?.village !== village) return null;
  const research =
    researchArtwork[itemId] ??
    (item.category === "equipment" ? equipmentArtPath(item.name) : undefined);
  if (research && (item.category === "equipment" || staticData.level(itemId, level))) {
    return { src: `${assetHost}/${research}`, kind: "portrait" };
  }
  if (!staticData.level(itemId, level)) return null;

  if (itemId === 1000001 || itemId === 1000034) {
    const src = hallArtwork(village, level);
    return src ? { src, kind: "level" } : null;
  }

  const official = fanKitBuildings[itemId];
  const asset = official?.[level];
  if (asset) {
    const shared = Object.values(official).filter((id) => id === asset).length > 1;
    return {
      src: `https://media.ffycdn.net/eu/supercell/${asset}.png?width=480`,
      kind: shared ? "shared" : "level",
      inset: fanKitInsets[asset],
    };
  }

  const catalog = indexedBuildings[itemId];
  if (catalog?.levels.includes(level)) {
    const path = catalog.path.split("/").map(encodeURIComponent).join("/");
    return {
      src: `${assetHost}/${path}/level_${level}.webp`,
      kind: catalog.shared?.includes(level) ? "shared" : "level",
    };
  }

  const portrait = heroPortraits[itemId];
  return portrait
    ? { src: `${assetHost}/heroes/${portrait}/portrait.webp`, kind: "portrait" }
    : null;
}
