import { Suspense } from "react";
import { PortalSkeleton } from "@/components/ui/portal-state";
import { QueuePicker } from "../../queue/picker";
import { QueueSheet } from "../../queue/queue-sheet";

export default function InterceptedQueue({ searchParams }: PageProps<"/dashboard/queue">) {
  return (
    <QueueSheet>
      <Suspense fallback={<PortalSkeleton label="Loading upgrades" />}>
        <QueuePicker searchParams={searchParams} sheet />
      </Suspense>
    </QueueSheet>
  );
}
