import { staticData } from "@builderqueue/core";

export function SiteFooter() {
  return (
    <footer className="mt-auto px-4 py-6 text-center text-xs text-zinc-500">
      Game data {staticData.version.slice(0, 7)} from {staticData.source.name}, synced{" "}
      {staticData.fetchedAt.slice(0, 10)}. Costs and times may differ after balance changes.
    </footer>
  );
}
