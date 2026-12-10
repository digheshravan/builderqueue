import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

const tabs = [
  { key: "upgrades", label: "Upgrades", href: (id: string) => `/dashboard?account=${id}` },
  {
    key: "progress",
    label: "Progress",
    href: (id: string) => `/dashboard/progress?account=${id}`,
  },
  { key: "walls", label: "Walls", href: (id: string) => `/dashboard/walls?account=${id}` },
  {
    key: "speedups",
    label: "Speed-ups",
    href: (id: string) => `/dashboard/speedups?account=${id}`,
  },
  { key: "helpers", label: "Helpers", href: (id: string) => `/dashboard/helpers?account=${id}` },
] as const;

export type PlannerTab = (typeof tabs)[number]["key"];

export function PlannerTabs({ accountId, current }: { accountId: string; current: PlannerTab }) {
  return (
    <nav aria-label="Village tools" className="flex flex-wrap gap-1">
      {tabs.map(({ key, label, href }) => (
        <Link
          key={key}
          href={href(accountId)}
          aria-current={key === current ? "page" : undefined}
          className={buttonVariants({
            variant: key === current ? "secondary" : "ghost",
            size: "touch",
          })}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
