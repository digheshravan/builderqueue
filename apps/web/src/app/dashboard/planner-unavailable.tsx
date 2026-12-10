import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { PortalState } from "@/components/ui/portal-state";

export function PlannerUnavailable({ title = "Village unavailable" }: { title?: string }) {
  return (
    <PortalState title={title} heading="h1">
      <Link href="/dashboard" className={buttonVariants({ variant: "link", size: "touch" })}>
        See all villages
      </Link>
    </PortalState>
  );
}
