import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";

export async function SiteHeader() {
  const user = await getCurrentUser();
  const accounts = user
    ? await (
        await createClient()
      )
        .from("accounts")
        .select("id,nickname")
        .eq("user_id", user.id)
        .order("created_at")
    : null;
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 py-2 border-b border-zinc-200 px-4 dark:border-zinc-800">
      <Link href="/" className={user ? "hidden font-semibold sm:inline" : "font-semibold"}>
        BuilderQueue
      </Link>
      {user ? (
        <>
          <nav className="flex gap-3 text-sm">
            <details className="relative">
              <summary className="cursor-pointer">Dashboard</summary>
              <div className="absolute left-0 z-10 mt-2 grid w-44 gap-1 rounded-md border border-zinc-200 bg-white p-2 shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
                <Link className="rounded px-2 py-1 hover:underline" href="/dashboard?account=all">
                  All accounts
                </Link>
                {accounts?.data?.map((account) => (
                  <Link
                    key={account.id}
                    className="break-words rounded px-2 py-1 hover:underline"
                    href={`/dashboard?account=${account.id}`}
                  >
                    {account.nickname}
                  </Link>
                ))}
                {accounts?.error && (
                  <Link className="px-2 py-1 underline" href="/accounts">
                    Open accounts
                  </Link>
                )}
              </div>
            </details>
            <Link href="/accounts">Accounts</Link>
            <Link href="/import">Import</Link>
            <Link href="/settings">Settings</Link>
          </nav>
          <form action="/auth/signout" method="post" className="ml-auto whitespace-nowrap">
            <button
              type="submit"
              className="text-sm text-zinc-600 hover:underline dark:text-zinc-400"
            >
              Sign out
            </button>
          </form>
        </>
      ) : (
        <Link href="/login" className="ml-auto text-sm">
          Sign in
        </Link>
      )}
    </header>
  );
}
