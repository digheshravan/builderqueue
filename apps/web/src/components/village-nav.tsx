"use client";

import { Menu } from "@base-ui/react/menu";
import { Castle, Check, ChevronDown, LayoutGrid, Settings2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { dropdownItem, dropdownList, dropdownPopup } from "@/components/ui/dropdown-styles";

export function VillageNav({
  accounts,
  failed,
}: {
  accounts: { id: string; nickname: string }[];
  failed: boolean;
}) {
  const path = usePathname();
  const selected = useSearchParams().get("account");
  const onDashboard = path === "/dashboard";
  const all = onDashboard && (!selected || selected === "all");
  const itemClass = `${dropdownItem} aria-[current=page]:bg-accent aria-[current=page]:font-semibold`;

  return (
    <Menu.Root key={`${path}:${selected ?? ""}`} modal={false}>
      <Menu.Trigger className="inline-flex min-h-touch items-center gap-1.5 rounded-lg px-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring data-popup-open:bg-muted">
        Dashboard <ChevronDown aria-hidden className="size-3.5 text-muted-foreground" />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner
          align="start"
          sideOffset={5}
          positionMethod="fixed"
          className="z-30 w-52 max-w-[var(--available-width)]"
        >
          <Menu.Popup className={`${dropdownPopup} ${dropdownList}`}>
            <Menu.LinkItem
              render={<Link href="/dashboard" />}
              closeOnClick
              className={itemClass}
              aria-current={all ? "page" : undefined}
            >
              <span className="flex min-w-0 items-center gap-2">
                <LayoutGrid aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                All villages
              </span>
              {all && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
            </Menu.LinkItem>
            {accounts.map((account) => {
              const active = onDashboard && selected === account.id;
              return (
                <Menu.LinkItem
                  key={account.id}
                  render={<Link href={`/dashboard?account=${account.id}`} />}
                  closeOnClick
                  className={itemClass}
                  aria-current={active ? "page" : undefined}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <Castle aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 [overflow-wrap:anywhere]">{account.nickname}</span>
                  </span>
                  {active && <Check aria-hidden className="size-4 shrink-0 text-primary" />}
                </Menu.LinkItem>
              );
            })}
            <Menu.LinkItem
              render={<Link href="/accounts" />}
              closeOnClick
              className={`${itemClass} ${failed ? "" : "sm:hidden"}`}
            >
              <span className="flex items-center gap-2">
                <Settings2 aria-hidden className="size-4 text-muted-foreground" />
                Manage accounts
              </span>
            </Menu.LinkItem>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
