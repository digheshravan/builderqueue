"use client";

import { RetryPanel } from "@/components/retry-panel";

export default function Error({ retry }: { retry: () => void }) {
  return <RetryPanel title={"Couldn't load accounts."} retry={retry} />;
}
