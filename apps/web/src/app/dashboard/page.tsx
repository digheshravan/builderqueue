import {
  dashboardStats,
  forecast,
  formatLocal,
  staleQueueIds,
  visibleLanes,
} from "@builderqueue/core";
import { loadAccountAvailability, loadAccountPlan, loadLoot } from "@builderqueue/db";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { requestNow } from "@/lib/now";
import { getSleepWindow, getTimezone } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { AllAccounts } from "./all-accounts";
import { HelpersStrip } from "./helpers-strip";
import { LaneCard } from "./lane-card";
import { LootForm } from "./loot-form";
import { StatCards } from "./stat-cards";

export default function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6">
      <h1 className="sr-only">Dashboard</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading lanes…</p>}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/dashboard">, "searchParams">) {
  const user = await requireUser();
  const { account: wanted } = await searchParams;
  const supabase = await createClient();
  if (wanted === "all") {
    const [now, timezone] = await Promise.all([requestNow(), getTimezone()]);
    const lanes = await loadAccountAvailability(supabase, user.id, now);
    return <AllAccounts lanes={lanes} now={now} timezone={timezone} />;
  }

  const { data: accounts, error } = await supabase
    .from("accounts")
    .select("id, nickname, last_export_at")
    .order("created_at");
  if (error) throw new Error("Could not load accounts.", { cause: error });
  const selected = accounts.find((a) => a.id === wanted) ?? accounts[0];
  if (!selected) {
    return (
      <p className="text-sm">
        No accounts yet.{" "}
        <Link href="/import" className="underline">
          Import your first export
        </Link>
        .
      </p>
    );
  }

  const [plan, sleep, now, loot] = await Promise.all([
    loadAccountPlan(supabase, selected.id),
    getSleepWindow(),
    requestNow(),
    loadLoot(supabase, selected.id),
  ]);
  if (!plan)
    return (
      <p className="text-sm">
        That account is unavailable.{" "}
        <Link href="/dashboard?account=all" className="underline">
          See all accounts
        </Link>
        .
      </p>
    );

  const lanes = visibleLanes(plan.lanes, plan.account.builderCount, now);
  const estimates = forecast(plan.lanes, loot, now);
  const values = Object.fromEntries(
    Object.entries(loot?.balances ?? {}).flatMap(([resource, b]) => {
      const key = resource === "dark_elixir" ? "dark" : resource;
      return [
        [key, b.amount],
        [key + "_rate", b.rate],
        ["storage_" + key, b.capacity],
      ];
    }),
  );
  const stale = plan.parsed
    ? staleQueueIds(
        plan.parsed,
        plan.lanes.flatMap((l) => l.queue),
      )
    : new Set<string>();

  return (
    <>
      <h2 className="text-2xl font-semibold">{selected.nickname}</h2>
      <p className="text-xs text-zinc-500">
        {selected.last_export_at
          ? `Export from ${formatLocal(Date.parse(selected.last_export_at) / 1000, sleep.timeZone)}. `
          : ""}
        <Link href="/import" className="underline">
          Import a newer one
        </Link>
      </p>
      <LootForm
        accountId={selected.id}
        values={values}
        updated={loot ? formatLocal(loot.updatedAt, sleep.timeZone) : null}
      />
      {plan.parsed && (
        <HelpersStrip helpers={plan.parsed.helpers} now={now} timezone={sleep.timeZone} />
      )}
      <StatCards stats={dashboardStats(lanes, now)} now={now} />
      <p className="text-xs text-zinc-500">
        Each timeline covers the next 14 days; the middle mark is day 7.
      </p>
      <ul className="grid grid-cols-1 items-start gap-3 md:grid-cols-2">
        {lanes.map((lane) => (
          <LaneCard
            key={lane.id}
            lane={lane}
            stale={stale}
            estimates={estimates}
            sleep={sleep}
            now={now}
          />
        ))}
      </ul>
    </>
  );
}
