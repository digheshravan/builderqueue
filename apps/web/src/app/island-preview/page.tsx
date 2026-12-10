import type { Metadata } from "next";
import { islandFixture } from "@/components/island/fixture";
import { IslandPreview } from "@/components/island/island-preview";

export const metadata: Metadata = { title: "Island preview · BuilderQueue" };

export default function IslandPreviewPage() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6 sm:py-8">
      <h1 className="mb-5 text-4xl font-semibold tracking-tight sm:text-5xl">Builder island</h1>
      <IslandPreview mode="demo" {...islandFixture()} />
    </div>
  );
}
