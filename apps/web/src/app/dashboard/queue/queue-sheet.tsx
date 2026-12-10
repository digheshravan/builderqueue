"use client";

import { Dialog } from "@base-ui/react/dialog";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { useOnline } from "@/lib/use-online";
import { DropdownContainer } from "@/components/ui/picture-select";
import { buttonVariants } from "@/components/ui/button";

export function QueueSheet({ children }: { children: ReactNode }) {
  const router = useRouter();
  const online = useOnline();
  const close = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const popup = useRef<HTMLDivElement>(null);

  useEffect(
    () => () => {
      const target = opener.current;
      requestAnimationFrame(() => {
        if (window.location.pathname === "/dashboard" && target?.isConnected) {
          target.focus({ preventScroll: true });
        }
      });
    },
    [],
  );

  return (
    <Dialog.Root
      open
      onOpenChange={(opened) => {
        if (!opened) router.back();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-30 bg-black/55 transition-opacity duration-[var(--motion-quick)] data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          ref={popup}
          initialFocus={() => {
            const focused = document.activeElement;
            if (focused instanceof HTMLElement) opener.current = focused;
            return close.current;
          }}
          className="fixed inset-x-0 bottom-0 z-40 mx-auto flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-border bg-background text-foreground shadow-2xl transition-transform duration-[var(--motion-settle)] data-ending-style:translate-y-full data-starting-style:translate-y-full sm:bottom-4 sm:rounded-2xl"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border bg-card p-3 sm:px-5">
            <Dialog.Title className="text-lg font-semibold tracking-tight">
              Choose an upgrade
            </Dialog.Title>
            <Dialog.Close
              ref={close}
              aria-label="Close queue picker"
              className={buttonVariants({ variant: "ghost", size: "touch-icon" })}
            >
              <X aria-hidden />
            </Dialog.Close>
          </div>
          {!online && (
            <p
              role="status"
              className="border-b border-border px-4 py-2 text-sm text-muted-foreground"
            >
              You’re offline. Reconnect to queue an upgrade.
            </p>
          )}
          <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
            <DropdownContainer.Provider value={popup}>{children}</DropdownContainer.Provider>
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
