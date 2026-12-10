import "server-only";
import { buildLanes, parseExport, staticData } from "@builderqueue/core";
import fixture from "../../../../../tests/fixtures/sample-export.json";
import type { IslandLane } from "./model";

export function islandFixture() {
  const parsed = parseExport(fixture);
  if (!parsed.ok) throw new Error("The bundled village fixture is invalid.");
  const lanes = buildLanes(parsed.value, staticData).lanes.flatMap((lane): IslandLane[] =>
    lane.kind === "helper"
      ? []
      : [
          {
            id: lane.key,
            kind: lane.kind,
            label: lane.label,
            job: lane.current
              ? `${lane.current.name} · L${lane.current.fromLevel} → ${lane.current.toLevel}`
              : null,
            finishAt: lane.current?.finishAt ?? null,
          },
        ],
  );
  return { lanes, exportedAt: parsed.value.exportedAt };
}
