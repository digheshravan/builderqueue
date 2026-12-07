import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-col gap-3 px-4 py-12">
      <h1 className="text-2xl font-semibold">BuilderQueue</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Paste your Clash of Clans export to plan the next upgrade for every builder.
      </p>
      <Suspense fallback={null}>
        <SignedInRedirect />
      </Suspense>
    </main>
  );
}

async function SignedInRedirect() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <Link href="/login" className="underline">
      Sign in
    </Link>
  );
}
