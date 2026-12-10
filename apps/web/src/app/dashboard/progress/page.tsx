import {
  builderBaseBuilders,
  progressSections,
  staticData,
  villageProgress,
} from "@builderqueue/core";
import { Suspense } from "react";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { AccountHeader } from "../account-header";
import { loadPlannerVillage } from "../planner-data";
import { PlannerUnavailable } from "../planner-unavailable";
import { upgradeArtwork, type UpgradeArt } from "../upgrade-art";
import { ProgressView } from "./progress-view";

export const metadata = { title: "Progress · BuilderQueue" };

export default function ProgressPage({ searchParams }: PageProps<"/dashboard/progress">) {
  return (
    <div className="mx-auto flex w-full max-w-7xl min-h-[75vh] flex-col gap-5 px-4 py-5 sm:gap-6 sm:px-6 sm:py-8">
      <Suspense fallback={<PortalSkeleton page label="Loading progress" />}>
        <Progress searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Progress({ searchParams }: Pick<PageProps<"/dashboard/progress">, "searchParams">) {
  const { account, section, supercharges, base } = await searchParams;
  const loaded = await loadPlannerVillage(account);
  if (!loaded) return <PlannerUnavailable />;
  const { plan, now, timezone } = loaded;
  const village = base === "builder" ? "builder" : "home";
  const list = progressSections(village);
  const current = list.find((s) => s.key === section)?.key ?? list[0]!.key;
  const sections = plan.parsed ? villageProgress(plan.parsed, staticData, now, village) : null;
  const shown = sections?.find((s) => s.key === current) ?? null;
  const art: Record<string, UpgradeArt | null> = Object.fromEntries(
    (shown?.groups ?? []).map((g) => {
      const level = Math.max(1, ...g.rows.map((r) => r.level));
      // Builder Base troop and hero art is numbered like the game data (Bomber 1–16), while
      // levels here are on the shared scale (Bomber 20): fall back to the highest picture.
      const top = staticData.lookup(g.itemId)?.levels.length ?? level;
      const picture =
        upgradeArtwork(village, g.itemId, level) ??
        (top < level ? upgradeArtwork(village, g.itemId, top) : null);
      return [g.itemId, picture ?? (village === "home" ? progressArt(g.itemId, g.name) : null)];
    }),
  );
  // Crafted Defenses: one picture per defense, keyed by its name.
  for (const g of shown?.groups ?? []) {
    if (g.subgroup && shown?.key === "crafted") art[g.subgroup] = craftedArt(g.subgroup);
  }

  return (
    <>
      <AccountHeader
        plan={plan}
        now={now}
        timezone={timezone}
        current="progress"
        village={village}
      />
      {sections && shown ? (
        <ProgressView
          accountId={plan.account.id}
          sections={sections}
          section={shown}
          art={art}
          builders={
            village === "builder" && plan.parsed
              ? builderBaseBuilders(plan.parsed)
              : plan.account.builderCount
          }
          village={village}
          hideSupercharges={supercharges === "hide"}
          now={now}
          timezone={timezone}
        />
      ) : (
        <PlannerUnavailable title="Import a village export to see your progress" />
      )}
    </>
  );
}

const assetHost = "https://assets.clashk.ing";
const slug = (name: string) => name.toLowerCase().replace(/['’.]/g, "").replace(/\s+/g, "_");

/** Pictures the upgrade-art catalog doesn't cover: guardians (ClashKingAssets `guardians/<name>/icon.webp`). */
function progressArt(itemId: number, name: string): UpgradeArt | null {
  if (itemId >= 107_000_000 && itemId < 108_000_000) {
    return { src: `${assetHost}/guardians/${slug(name)}/icon.webp`, kind: "portrait" };
  }
  return null;
}

/** Crafted Defense picture (ClashKingAssets `buildings/seasonal-defense/<name>/level_1.webp`). */
function craftedArt(name: string): UpgradeArt {
  return {
    src: `${assetHost}/buildings/seasonal-defense/${slug(name)}/level_1.webp`,
    kind: "portrait",
  };
}
