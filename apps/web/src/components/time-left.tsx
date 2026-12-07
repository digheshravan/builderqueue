"use client";

import { formatDuration } from "@builderqueue/core/format";
import { useEffect, useState } from "react";

/** Countdown to `at` (UTC seconds). Starts from the server's clock so hydration matches. */
export function TimeLeft({ at, now, done = "now" }: { at: number; now: number; done?: string }) {
  const [current, setCurrent] = useState(now);
  useEffect(() => {
    const tick = () => setCurrent(Math.floor(Date.now() / 1000));
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 15_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [now]);
  return <>{at > current ? formatDuration(at - current) : done}</>;
}
