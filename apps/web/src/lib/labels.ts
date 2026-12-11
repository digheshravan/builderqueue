import { MAX_HOME_BUILDERS, type LaneKind, type Resource } from "@builderqueue/core";

export function laneLabel(kind: LaneKind, slot: number): string {
  if (kind === "builder") return `Builder ${slot}`;
  if (kind === "goblin") return `Builder ${MAX_HOME_BUILDERS + 1}`;
  if (kind === "bb_builder") return `BB Builder ${slot}`;
  if (kind === "bb_lab") return "Star Laboratory";
  if (kind === "lab") return slot > 1 ? `Laboratory ${slot}` : "Laboratory";
  if (kind === "pet") return slot > 1 ? `Pet House ${slot}` : "Pet House";
  return `Helper ${slot}`;
}

export const RESOURCE_LABEL: Record<Resource, string> = {
  gold: "gold",
  elixir: "elixir",
  dark_elixir: "dark elixir",
  builder_gold: "builder gold",
  builder_elixir: "builder elixir",
  gems: "gems",
  ore: "ore",
  unknown: "resources",
};
