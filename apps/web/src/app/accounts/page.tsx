import { formatLocal } from "@builderqueue/core";
import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getTimezone } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";
import { RenameForm } from "./rename-form";

export default function AccountsPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Accounts</h1>
        <Link href="/import" className="text-sm underline">
          Import an export
        </Link>
      </div>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading accounts…</p>}>
        <AccountList />
      </Suspense>
    </main>
  );
}

async function AccountList() {
  await requireUser();
  const supabase = await createClient();
  const [timezone, { data: accounts, error }] = await Promise.all([
    getTimezone(),
    supabase
      .from("accounts")
      .select("id, tag, nickname, th_level, builder_count, last_export_at")
      .order("created_at"),
  ]);

  if (error) return <p className="text-sm text-red-600">Couldn’t load your accounts.</p>;
  if (!accounts?.length) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        No accounts yet.{" "}
        <Link href="/import" className="underline">
          Import your first export
        </Link>
        .
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-3">
      {accounts.map((a) => (
        <li key={a.id} className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="font-medium">{a.nickname}</p>
            <p className="font-mono text-xs text-zinc-500">{a.tag}</p>
          </div>
          <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">
            TH{a.th_level ?? "?"} · {a.builder_count} builders · last import{" "}
            {a.last_export_at
              ? formatLocal(Date.parse(a.last_export_at) / 1000, timezone)
              : "never"}
          </p>
          <div className="mt-3">
            <RenameForm accountId={a.id} nickname={a.nickname} />
          </div>
        </li>
      ))}
    </ul>
  );
}
