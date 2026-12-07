import { CORE_VERSION } from "@builderqueue/core";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col gap-3 px-4 py-12">
      <h1 className="text-2xl font-semibold">BuilderQueue</h1>
      <p className="text-zinc-600 dark:text-zinc-400">
        Paste your Clash of Clans export to plan the next upgrade for every builder. Import arrives
        in Phase 2.
      </p>
      <p className="text-xs text-zinc-500">core {CORE_VERSION}</p>
    </main>
  );
}
