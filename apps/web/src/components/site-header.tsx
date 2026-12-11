import { headers } from "next/headers";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/auth";
import { isLocalHost, ownerModeEmail } from "@/lib/owner-mode";
import { ThemeSwitch } from "./theme-switch";
import { VillageNav } from "./village-nav";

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
  // Local no-sign-in mode: signing out would just sign the owner back in.
  const host = ((await headers()).get("host") ?? "").replace(/:\d+$/, "");
  const ownerMode = ownerModeEmail() !== null && isLocalHost(host);
  const navLink = "min-h-touch min-w-touch items-center hover:underline";
  return (
    <header
      className={`min-h-14 items-center border-b border-border bg-card py-1 ${
        user
          ? "grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-1 px-2 sm:flex sm:flex-wrap sm:gap-x-4 sm:px-4"
          : "flex flex-wrap gap-x-2 gap-y-1 px-3 sm:gap-x-4 sm:px-4"
      }`}
    >
      <Link
        href="/"
        className={
          user
            ? "hidden min-h-touch items-center font-medium sm:inline-flex"
            : "inline-flex min-h-touch items-center font-medium"
        }
      >
        BuilderQueue
      </Link>
      {user ? (
        <>
          <nav aria-label="Main" className="flex flex-wrap gap-x-1 text-sm sm:gap-x-3">
            <VillageNav accounts={accounts?.data ?? []} failed={Boolean(accounts?.error)} />
            <Link className={`${navLink} hidden sm:inline-flex`} href="/accounts">
              Accounts
            </Link>
            <Link className={`${navLink} inline-flex`} href="/import">
              Import
            </Link>
            <Link className={`${navLink} inline-flex`} href="/settings">
              Settings
            </Link>
          </nav>
          {ownerMode ? (
            <span aria-hidden className="sm:ml-auto" />
          ) : (
            <form
              action="/auth/signout"
              method="post"
              data-allow-offline
              className="whitespace-nowrap sm:ml-auto"
            >
              <button
                type="submit"
                className="min-h-touch min-w-touch text-sm text-muted-foreground hover:underline"
              >
                Sign out
              </button>
            </form>
          )}
        </>
      ) : (
        <Link href="/login" className="ml-auto inline-flex min-h-touch items-center text-sm">
          Sign in
        </Link>
      )}
      <ThemeSwitch />
    </header>
  );
}
