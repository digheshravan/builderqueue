"use client";

import { RetryPanel } from "@/components/retry-panel";

export default function PortalError({ retry }: { retry: () => void }) {
  return <RetryPanel title="BuilderQueue couldn’t load this page." retry={retry} />;
}
