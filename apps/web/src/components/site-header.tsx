import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="flex h-14 items-center gap-4 border-b border-zinc-200 px-4 dark:border-zinc-800">
      <Link href="/" className={user ? "hidden font-semibold sm:inline" : "font-semibold"}>
        BuilderQueue
      </Link>
      {user ? (
        <>
          <nav className="flex gap-3 text-sm">
            <Link href="/dashboard">Dashboard</Link>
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
