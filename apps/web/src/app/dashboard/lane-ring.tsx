import { canPlanLane } from "@builderqueue/core/schedule";
import { formatLocal } from "@builderqueue/core/format";
import { Check, FlaskConical, Hammer, PawPrint, Pickaxe, Wrench } from "lucide-react";
import Link from "next/link";
import { laneLabel } from "@/lib/labels";
import { laneAvailability, type VillageLane } from "./village-availability";

const laneStyles = {
  builder: { Icon: Hammer, short: "B" },
  goblin: { Icon: Hammer, short: "B7" },
  lab: { Icon: FlaskConical, short: "Lab" },
  pet: { Icon: PawPrint, short: "Pet" },
  bb_builder: { Icon: Pickaxe, short: "BB" },
  bb_lab: { Icon: FlaskConical, short: "Star" },
  helper: { Icon: Wrench, short: "H" },
};

export function LaneRing({
  lane,
  exportedAt,
  now,
  timezone,
}: {
  lane: VillageLane;
  exportedAt: number | null;
  now: number;
  timezone: string;
}) {
  if (lane.kind === "goblin" && (lane.finishAt === null || lane.finishAt <= now)) return null;
  const activity = laneAvailability(lane, exportedAt, now);
  const { Icon, short } = laneStyles[lane.kind];
  const ready = activity.status === "ready";
  const progress = "progress" in activity ? activity.progress : undefined;
  const label = lane.helperName ?? laneLabel(lane.kind, lane.slot);
  const shortLabel =
    lane.kind === "goblin"
      ? short
      : lane.kind === "lab" || lane.kind === "pet" || lane.kind === "bb_lab"
        ? `${short}${lane.slot > 1 ? ` ${lane.slot}` : ""}`
        : `${short}${lane.slot}`;
  const status = ready
    ? lane.kind === "helper"
      ? "Ready"
      : "Free"
    : activity.status === "unknown"
      ? "Unknown"
      : progress === undefined
        ? "Busy"
        : `${progress}%`;
  const detail =
    activity.status === "timed" && lane.finishAt !== null
      ? `${progress === undefined ? "Progress unavailable" : `${progress}% of time since export`}. ${lane.kind === "helper" ? "Ready" : "Finishes"} ${formatLocal(lane.finishAt, timezone)}.`
      : ready
        ? `${lane.kind === "helper" ? "Ready" : "Free"} now.`
        : "Cooldown unavailable.";
  const className =
    "grid min-h-touch min-w-touch justify-items-center gap-0.5 rounded-lg px-1.5 py-1 text-center";
  const content = (
    <>
      <span
        className={`relative grid size-9 place-items-center ${ready ? "text-primary" : "text-muted-foreground"}`}
      >
        <svg
          aria-hidden
          className="absolute inset-0 size-full -rotate-90"
          viewBox="0 0 36 36"
          fill="none"
        >
          <circle className="stroke-border" cx="18" cy="18" r="15" strokeWidth="2.5" />
          {(ready || progress !== undefined) && (
            <circle
              className="stroke-current transition-[stroke-dasharray] duration-[var(--motion-settle)]"
              cx="18"
              cy="18"
              r="15"
              pathLength="100"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray={`${ready ? 100 : progress} 100`}
            />
          )}
        </svg>
        {ready ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Icon className="size-3.5" aria-hidden />
        )}
      </span>
      <span aria-hidden className="text-xs font-medium">
        {shortLabel}
      </span>
      <span
        aria-hidden
        className={`text-xs tabular-nums ${ready ? "text-primary" : "text-muted-foreground"}`}
      >
        {status}
      </span>
      <span className="sr-only">
        {label}. {detail} {lane.queued > 0 && `${lane.queued} queued. `}
        {canPlanLane(lane) && "Open queue."}
      </span>
    </>
  );

  return (
    <li>
      {!canPlanLane(lane) ? (
        <div className={className} title={`${label} · ${detail}`}>
          {content}
        </div>
      ) : (
        <Link
          className={`${className} hover:bg-muted`}
          href={`/dashboard/queue?lane=${lane.id}`}
          prefetch={false}
          scroll={false}
          title={`${label} · ${detail}`}
        >
          {content}
        </Link>
      )}
    </li>
  );
}
