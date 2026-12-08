import { formatLocal } from "@builderqueue/core";
import Link from "next/link";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button";
import { PortalSkeleton, PortalState } from "@/components/ui/portal-state";
import { VerifyVillage } from "@/components/verify-village";
import { requireUser } from "@/lib/auth";
import { getTimezone } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { RenameForm } from "./rename-form";

export const metadata = { title: "Accounts · BuilderQueue" };

export default function AccountsPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-9">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-4xl font-semibold tracking-tight">Accounts</h1>
        <Link href="/import" className={buttonVariants({ variant: "outline", size: "touch" })}>
          Import an export
        </Link>
      </div>
      <Suspense fallback={<PortalSkeleton page label="Loading accounts" />}>
        <AccountList />
      </Suspense>
    </div>
  );
}

async function AccountList() {
  await requireUser();
  const supabase = await createClient();
  const [timezone, { data: accounts, error }] = await Promise.all([
    getTimezone(),
    supabase
      .from("accounts")
      .select("id, tag, nickname, th_level, builder_count, last_export_at, coc_verified_at")
      .order("created_at"),
  ]);

  if (error) throw error;
  if (!accounts?.length) {
    return (
      <PortalState title="No accounts yet">
        <Link href="/import" className={buttonVariants({ variant: "link", size: "touch" })}>
          Import your first export
        </Link>
      </PortalState>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {accounts.map((a) => (
        <li key={a.id} className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{a.nickname}</p>
            <p className="font-mono text-xs text-muted-foreground">{a.tag}</p>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            TH{a.th_level ?? "?"} · {a.builder_count} builders · last import{" "}
            {a.last_export_at
              ? formatLocal(Date.parse(a.last_export_at) / 1000, timezone)
              : "never"}
          </p>
          <div className="mt-3 space-y-3">
            <RenameForm accountId={a.id} nickname={a.nickname} />
            <VerifyVillage key={a.tag} tag={a.tag} verified={!!a.coc_verified_at} />
          </div>
        </li>
      ))}
    </ul>
  );
}
