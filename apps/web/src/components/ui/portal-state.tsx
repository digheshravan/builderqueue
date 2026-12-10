import type { ReactNode } from "react";

export function PortalState({
  title,
  children,
  heading: Heading = "h2",
}: {
  title: string;
  children?: ReactNode;
  heading?: "h1" | "h2";
}) {
  return (
    <section className="rounded-xl border border-border bg-card px-4 py-5">
      <Heading className="font-semibold">{title}</Heading>
      {children && <div className="mt-2 space-y-2 text-sm text-muted-foreground">{children}</div>}
    </section>
  );
}

export function PortalSkeleton({ label, page = false }: { label: string; page?: boolean }) {
  return (
    <div role="status" className={`space-y-3 ${page ? "min-h-[calc(100svh-3.5rem)]" : ""}`}>
      <span className="sr-only">{label}</span>
      <div aria-hidden className="h-28 motion-safe:animate-pulse rounded-xl bg-muted" />
      <div aria-hidden className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[0, 1, 2, 3].map((slot) => (
          <div key={slot} className="h-16 motion-safe:animate-pulse rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
