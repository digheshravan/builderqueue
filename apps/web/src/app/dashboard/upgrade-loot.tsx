"use client";

import type { Resource } from "@builderqueue/core";
import { formatCompact } from "@builderqueue/core/format";
import { ChevronDown } from "lucide-react";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/form-styles";
import { RESOURCE_LABEL } from "@/lib/labels";
import { useOnline } from "@/lib/use-online";
import { saveResourceBalance } from "./loot-action";

export function UpgradeLoot({
  accountId,
  resource,
  cost,
  balance,
  initiallyOpen = false,
  inline = false,
}: {
  accountId: string;
  resource: Resource;
  cost: number;
  balance: number | null;
  initiallyOpen?: boolean;
  inline?: boolean;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const label = RESOURCE_LABEL[resource];
  const remaining = balance === null ? null : Math.max(0, cost - balance);
  const amount = (value: number) => `${formatCompact(value)} ${label}`;
  const editable = resource === "gold" || resource === "elixir" || resource === "dark_elixir";
  const shortfall =
    remaining === null
      ? editable
        ? "Balance not set"
        : "Cost details"
      : remaining === 0
        ? "Fully funded"
        : `${amount(remaining)} left`;

  const contents = (
    <div className="space-y-3 p-3">
      <dl className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-3" aria-live="polite">
        <div className="col-span-2 sm:col-span-1">
          <dt className="text-muted-foreground">Remaining {label}</dt>
          <dd className="break-words font-semibold tabular-nums">
            {remaining === null ? "—" : amount(remaining)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Current balance</dt>
          <dd className="break-words font-semibold tabular-nums">
            {balance === null ? (editable ? "Not set" : "Unavailable") : amount(balance)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Upgrade cost</dt>
          <dd className="break-words font-semibold tabular-nums">{amount(cost)}</dd>
        </div>
      </dl>
      {editable && <BalanceEditor accountId={accountId} resource={resource} balance={balance} />}
    </div>
  );
  if (inline) {
    return (
      <section aria-label="Upgrade loot" className="rounded-xl border border-border bg-background">
        <p className="border-b border-border px-3 py-2 text-sm font-semibold">Upgrade loot</p>
        {contents}
      </section>
    );
  }

  return (
    <details
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      className="group rounded-lg border border-border bg-background"
    >
      <summary className="flex min-h-touch cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-sm font-medium [&::-webkit-details-marker]:hidden">
        <span>Upgrade loot</span>
        <span className="flex items-center gap-2 text-right tabular-nums text-muted-foreground">
          <span
            className={
              remaining === 0
                ? "text-primary"
                : remaining
                  ? "text-amber-800 dark:text-amber-300"
                  : undefined
            }
          >
            {shortfall}
          </span>
          <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
        </span>
      </summary>
      <div className="border-t border-border">{contents}</div>
    </details>
  );
}

function BalanceEditor({
  accountId,
  resource,
  balance,
}: {
  accountId: string;
  resource: Resource;
  balance: number | null;
}) {
  const [message, action, pending] = useActionState(saveResourceBalance, "");
  const online = useOnline();
  return (
    <form key={balance ?? "unset"} action={action} className="space-y-2">
      <input type="hidden" name="accountId" value={accountId} />
      <input type="hidden" name="resource" value={resource} />
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-32 flex-1 space-y-1 text-xs">
          <span>Current {RESOURCE_LABEL[resource]} balance</span>
          <input
            name="balance"
            required
            inputMode="decimal"
            defaultValue={balance ?? ""}
            placeholder="e.g. 24.5M"
            className={`${fieldClass} w-full`}
          />
        </label>
        <Button type="submit" variant="outline" size="touch" disabled={pending || !online}>
          {pending ? "Saving…" : "Update balance"}
        </Button>
      </div>
      {message && (
        <p role="status" className="text-xs text-muted-foreground">
          {message}
        </p>
      )}
    </form>
  );
}
