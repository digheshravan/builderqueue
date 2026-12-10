import { Suspense } from "react";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { QueuePicker } from "./picker";

export const metadata = { title: "Queue an upgrade · BuilderQueue" };

export default function QueuePage({ searchParams }: PageProps<"/dashboard/queue">) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-6">
      <Suspense fallback={<PortalSkeleton page label="Loading upgrades" />}>
        <QueuePicker searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
