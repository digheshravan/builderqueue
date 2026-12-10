import type { Village } from "@builderqueue/core";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const tabs = [
  { key: "upgrades", label: "Upgrades", path: "/dashboard", builder: true },
  { key: "progress", label: "Progress", path: "/dashboard/progress", builder: true },
  { key: "walls", label: "Walls", path: "/dashboard/walls", builder: true },
  { key: "speedups", label: "Speed-ups", path: "/dashboard/speedups", builder: false },
  { key: "helpers", label: "Helpers", path: "/dashboard/helpers", builder: false },
] as const;

export type PlannerTab = (typeof tabs)[number]["key"];

/** The tabs a village has: the Builder Base has no helpers or speed-up planner yet. */
export function tabsFor(village: Village) {
  return tabs.filter((t) => village === "home" || t.builder);
}

/** A planner tab's link; the Builder Base keeps `base=builder` in every link. */
export function tabHref(key: PlannerTab, accountId: string, village: Village) {
  const path = tabs.find((t) => t.key === key)!.path;
  return `${path}?account=${accountId}${village === "builder" ? "&base=builder" : ""}`;
}

export function PlannerTabs({
  accountId,
  current,
  village = "home",
}: {
  accountId: string;
  current: PlannerTab;
  village?: Village;
}) {
  return (
    <nav aria-label="Village tools" className="flex flex-wrap gap-1">
      {tabsFor(village).map(({ key, label }) => (
        <Link
          key={key}
          href={tabHref(key, accountId, village)}
          aria-current={key === current ? "page" : undefined}
          className={buttonVariants({
            variant: key === current ? "secondary" : "ghost",
            size: "touch",
          })}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
