import { formatDuration } from "@builderqueue/core/format";

export interface IslandLane {
  id: string;
  kind: "builder" | "lab" | "pet" | "bb_builder";
  label: string;
  job: string | null;
  finishAt: number | null;
}

export interface IslandStation extends IslandLane {
  x: number;
  z: number;
  progress: number;
  ready: boolean;
  remaining: string;
}

export const DEMO_RATE = 3600;
export const DEMO_OFFSET = 18 * 3600;

/** Shared outline in world coordinates. Both renderers use this footprint. */
export const shore = [
  [-5.15, -1.2],
  [-4.3, -2.85],
  [-2.45, -3.35],
  [0.1, -3.48],
  [3.35, -3.05],
  [5.05, -1.95],
  [5.3, 0.45],
  [4.48, 2.65],
  [2.42, 3.35],
  [-0.32, 3.5],
  [-3.24, 3.05],
  [-4.92, 1.7],
] as const;

export function demoTime(exportedAt: number, realSeconds: number) {
  return exportedAt + DEMO_OFFSET + Math.max(0, realSeconds) * DEMO_RATE;
}

export function islandStations(
  lanes: readonly IslandLane[],
  exportedAt: number | null,
  now: number,
): IslandStation[] {
  const rows = Math.ceil(lanes.length / 4);
  return lanes.map((lane, i) => {
    const row = Math.floor(i / 4);
    const count = Math.min(lanes.length - row * 4, 4);
    const x = ((i % 4) - (count - 1) / 2) * 2.22 + (row % 2 ? 0.18 : 0);
    const z = rows === 1 ? 0 : (row / (rows - 1) - 0.5) * 4.45;
    const left = Math.max(0, (lane.finishAt ?? now) - now);
    const duration = exportedAt === null ? 0 : (lane.finishAt ?? exportedAt) - exportedAt;
    return {
      ...lane,
      x,
      z,
      ready: left === 0,
      progress: left === 0 ? 1 : duration > 0 ? Math.max(0, 1 - left / duration) : 0,
      remaining: left === 0 ? "Free now" : left < 60 ? "<1m" : formatDuration(left),
    };
  });
}

export function islandPalette(night: boolean) {
  return night
    ? {
        grass: "#36594e",
        edge: "#2a5048",
        rock: ["#405051", "#354445", "#465957", "#2d3a3e"],
        roofs: "#315650",
        walls: "#b2a991",
        tree: "#2c4d45",
        path: "#819486",
        accent: "#83e8cd",
        ink: "#152d28",
        lab: "#738f9e",
        pet: "#958171",
      }
    : {
        grass: "#799c79",
        edge: "#557b63",
        rock: ["#747b75", "#626f6b", "#8c8d82", "#4f5f60"],
        roofs: "#34665a",
        walls: "#d9c7a5",
        tree: "#376d58",
        path: "#aaaf89",
        accent: "#b6ffdc",
        ink: "#23433b",
        lab: "#668b9b",
        pet: "#a67857",
      };
}
