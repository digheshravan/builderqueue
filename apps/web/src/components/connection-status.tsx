"use client";

import { useEffect } from "react";
import { useOnline } from "@/lib/use-online";

export function ConnectionStatus() {
  const online = useOnline();
  useEffect(() => {
    function blockOfflineWrite(event: SubmitEvent) {
      if (
        !navigator.onLine &&
        event.target instanceof HTMLFormElement &&
        event.target.method === "post" &&
        // Sign out must always go through; navigator.onLine can be wrong (VPN, hotspot, localhost).
        !event.target.hasAttribute("data-allow-offline")
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }
    window.addEventListener("submit", blockOfflineWrite, true);
    return () => window.removeEventListener("submit", blockOfflineWrite, true);
  }, []);
  if (online) return null;
  return (
    <p
      role="status"
      className="border-b border-border bg-card px-4 py-2 text-center text-sm text-muted-foreground"
    >
      You’re offline. Saved information stays on screen. Reconnect to make changes.
    </p>
  );
}
