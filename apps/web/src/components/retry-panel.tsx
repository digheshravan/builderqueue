"use client";

import { useOnline } from "@/lib/use-online";
import { Button } from "./ui/button";

export function RetryPanel({
  title,
  retry,
  heading: Heading = "h1",
}: {
  title: string;
  retry: () => void;
  heading?: "h1" | "h2";
}) {
  const online = useOnline();
  return (
    <section
      role="alert"
      className="mx-auto my-4 w-full max-w-2xl space-y-3 rounded-xl border border-border bg-card p-4"
    >
      <Heading className="font-semibold">{title}</Heading>
      <Button onClick={retry} disabled={!online} size="touch" variant="outline">
        Try again
      </Button>
    </section>
  );
}
