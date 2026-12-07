import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { getTimezone } from "@/lib/profile";
import { ImportForm } from "./import-form";

export default function ImportPage() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-8">
      <h1 className="text-2xl font-semibold">Import export</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading…</p>}>
        <AuthedImport />
      </Suspense>
    </main>
  );
}

async function AuthedImport() {
  await requireUser();
  return <ImportForm timezone={await getTimezone()} />;
}
