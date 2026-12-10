import { formatLocal } from "@builderqueue/core";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { PlannerTabs, type PlannerTab } from "./planner-tabs";

export function PlannerHeader({
  accountId,
  nickname,
  title,
  current,
  exportedAt,
  timezone,
  children,
}: {
  accountId: string;
  nickname: string;
  title: string;
  current: PlannerTab;
  exportedAt: number | null;
  timezone: string;
  children?: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby="planner-title"
      className="space-y-4 rounded-2xl border border-border bg-hero p-4 text-hero-text sm:p-6"
    >
      <div className="min-w-0">
        <Link
          href={`/dashboard?account=${accountId}`}
          className="inline-flex min-h-touch items-center gap-1 text-sm font-medium text-primary underline-offset-4 hover:underline"
        >
          <ChevronLeft aria-hidden className="size-4" /> {nickname}
        </Link>
        <h1 id="planner-title" className="text-4xl font-semibold tracking-tight">
          {title}
        </h1>
        {exportedAt !== null && (
          <p className="mt-1 text-sm text-hero-muted">
            From your export of {formatLocal(exportedAt, timezone)}
          </p>
        )}
      </div>
      <PlannerTabs accountId={accountId} current={current} />
      {children}
    </section>
  );
}
