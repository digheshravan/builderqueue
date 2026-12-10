"use client";

import { RetryPanel } from "@/components/retry-panel";
import { QueueSheet } from "../../queue/queue-sheet";

export default function PickerError({ retry }: { retry: () => void }) {
  return (
    <QueueSheet>
      <RetryPanel heading="h2" title="Couldn’t load upgrades." retry={retry} />
    </QueueSheet>
  );
}
