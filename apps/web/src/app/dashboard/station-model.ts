import {
  canPlanLane,
  scheduleLane,
  staticData,
  type LootResource,
  type LootSnapshot,
  type ParsedExport,
  type Resource,
  type Village,
} from "@builderqueue/core";
import type { StoredPlanLane } from "@builderqueue/db";
import { laneLabel } from "../../lib/labels";
import { upgradeArtwork, type UpgradeArt } from "./upgrade-art";

type Upgrade = {
  name: string;
  from: number | null;
  to: number | null;
  targetArt: UpgradeArt | null;
};

export type Station = {
  id: string;
  laneId: string | null;
  name: string;
  /** The physical building behind a lane station when the name doesn't already say it. */
  building: string | null;
  group: "builders" | "specialists";
  /** False for the event (goblin) builder: shown from the export, never planned. */
  planning: boolean;
  level: number | null;
  mixedLevels: boolean;
  art: UpgradeArt | null;
  current: (Upgrade & { finishAt: number }) | null;
  next:
    | (Upgrade & {
        id: string;
        startAt: number;
        fromArt: UpgradeArt | null;
        durationSec: number;
        resource: Resource;
        cost: number;
        balance: number | null;
        stale: boolean;
      })
    | null;
};

const builderHut = 1000015;
const bobHut = 1000064;
const laboratory = 1000007;
const petHouse = 1000068;
const blacksmith = 1000070;
const builderHall = 1000034;
const ottoOutpost = 1000078;
const botoShack = 1000047;
const starLaboratory = 1000046;
const goblinBuilderArt: UpgradeArt = {
  src: "https://assets.clashk.ing/troops/goblin/portrait.webp",
  kind: "portrait",
};

export function villageStations({
  village,
  parsed,
  lanes,
  loot,
  stale,
  now,
}: {
  village: Village;
  parsed: ParsedExport | null;
  lanes: readonly StoredPlanLane[];
  loot: LootSnapshot | null;
  stale: ReadonlySet<string>;
  now: number;
}): Station[] {
  const instances = parsed?.instances.filter((item) => item.village === village) ?? [];
  const copies = (itemId: number) => instances.filter((item) => item.itemId === itemId);

  function makeStation(
    name: string,
    group: Station["group"],
    itemId: number,
    lane?: StoredPlanLane,
    building: string | null = null,
  ): Station {
    const levels = new Set(copies(itemId).map((item) => item.level));
    const level = levels.size === 1 ? ([...levels][0] ?? null) : null;
    const schedule = lane ? scheduleLane(lane, now) : null;
    const first = schedule?.segments[0];
    const currentItemId = schedule?.idle === false ? (lane?.currentItemId ?? null) : null;
    const currentFrom = lane?.currentFromLevel ?? null;
    const currentTarget = currentFrom === null ? null : currentFrom + 1;
    return {
      id: lane?.id ?? `building-${itemId}`,
      laneId: lane?.id ?? null,
      name,
      building,
      group,
      planning: true,
      level,
      mixedLevels: levels.size > 1,
      art: upgradeArtwork(village, itemId, level),
      current:
        currentItemId === null || !schedule
          ? null
          : {
              name: staticData.nameOf(currentItemId).name,
              from: currentFrom,
              to: currentTarget,
              targetArt: upgradeArtwork(village, currentItemId, currentTarget),
              finishAt: schedule.freeAt,
            },
      next: first
        ? {
            id: first.item.id,
            name: staticData.nameOf(first.item.itemId).name,
            from: first.item.targetLevel - 1,
            to: first.item.targetLevel,
            fromArt: upgradeArtwork(village, first.item.itemId, first.item.targetLevel - 1),
            targetArt: upgradeArtwork(village, first.item.itemId, first.item.targetLevel),
            startAt: first.startAt,
            durationSec: first.item.durationSec,
            resource: first.item.resource,
            cost: first.item.cost,
            balance: loot?.balances[first.item.resource as LootResource]?.amount ?? null,
            stale: stale.has(first.item.id),
          }
        : null,
    };
  }

  if (village === "builder") {
    const cards = [
      { name: "Master Builder", itemId: builderHall },
      { name: "O.T.T.O.", itemId: ottoOutpost },
      { name: "B.O.T.O.", itemId: botoShack },
    ];
    const builders = lanes
      .filter((lane) => lane.kind === "bb_builder")
      .map((lane) => {
        const card = cards[lane.slot - 1];
        // Builder Base lanes are saved logical slots, including any still awaiting an export.
        const name =
          lane.slot === 1 || (card && copies(card.itemId).length > 0) ? card?.name : null;
        return makeStation(
          name ?? laneLabel(lane.kind, lane.slot),
          "builders",
          card?.itemId ?? builderHall,
          lane,
        );
      });
    const starLab = lanes
      .filter(
        (lane) =>
          lane.kind === "bb_lab" &&
          (copies(starLaboratory).length > 0 || lane.currentItemId !== null || lane.queue.length),
      )
      .map((lane) =>
        makeStation(laneLabel(lane.kind, lane.slot), "specialists", starLaboratory, lane),
      );
    return [...builders, ...starLab];
  }

  const normal = copies(builderHut).filter((item) => !item.running || (item.level ?? 0) > 0).length;
  const bob = copies(bobHut).some((item) => !item.running || (item.level ?? 0) > 0);
  const homeLanes = lanes.filter((lane) => lane.kind === "builder" && canPlanLane(lane));
  const builders = parsed ? homeLanes.slice(0, normal + Number(bob)) : homeLanes;
  const result = builders.map((lane, index) => {
    const isBob = bob && index === normal;
    // Name the lane as the queue and Telegram do; the hut stays visible beside its level.
    return makeStation(
      laneLabel(lane.kind, lane.slot),
      "builders",
      isBob ? bobHut : builderHut,
      lane,
      isBob ? "B.O.B.’s Hut" : "Builder’s Hut",
    );
  });
  // The event builder appears only while the latest export flags a job `extra`.
  for (const lane of lanes) {
    if (lane.kind !== "goblin" || lane.finishAt === null || lane.finishAt <= now) continue;
    const station = makeStation(
      laneLabel(lane.kind, lane.slot),
      "builders",
      builderHut,
      lane,
      "Goblin Builder",
    );
    result.push({
      ...station,
      planning: false,
      level: null,
      mixedLevels: false,
      art: goblinBuilderArt,
      next: null,
    });
  }
  for (const lane of lanes) {
    const itemId = lane.kind === "lab" ? laboratory : lane.kind === "pet" ? petHouse : null;
    if (
      itemId !== null &&
      (copies(itemId).length || lane.currentItemId !== null || lane.queue.length)
    ) {
      result.push(makeStation(laneLabel(lane.kind, lane.slot), "specialists", itemId, lane));
    }
  }
  if (copies(blacksmith).length) {
    result.push(makeStation("Blacksmith", "specialists", blacksmith));
  }
  return result;
}
