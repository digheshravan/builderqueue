"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass, labelClass } from "@/components/ui/form-styles";
import { useOnline } from "@/lib/use-online";
import { saveAccountLoot } from "./loot-action";

export function LootForm({
  accountId,
  values,
  updated,
}: {
  accountId: string;
  values: Record<string, number | null>;
  updated: string | null;
}) {
  const [message, action, pending] = useActionState(saveAccountLoot, "");
  const online = useOnline();
  return (
    <details className="rounded-lg border border-border bg-background px-3">
      <summary className="min-h-touch cursor-pointer rounded-md py-3 text-sm font-medium">
        {updated ? "Edit loot and farming rates" : "Set loot and farming rates"}
      </summary>
      <form key={JSON.stringify(values)} action={action} className="space-y-4 pb-3">
        {updated && <p className="text-sm text-muted-foreground">Last updated {updated}</p>}
        <p className="text-sm text-muted-foreground">
          Enter whole amounts or shorthand such as 14.2M. Capacity is optional.
        </p>
        <input type="hidden" name="accountId" value={accountId} />
        {Object.entries({ gold: "Gold", elixir: "Elixir", dark: "Dark elixir" }).map(
          ([key, label]) => (
            <fieldset
              key={key}
              className="grid min-w-0 grid-cols-3 gap-2 border-t border-border pt-2"
            >
              <legend className="pr-2 text-sm font-semibold">{label}</legend>
              {Object.entries({
                [key]: "Balance",
                [`${key}_rate`]: "Per day",
                [`storage_${key}`]: "Capacity",
              }).map(([name, description]) => (
                <label key={name} className={labelClass}>
                  {description}
                  <input
                    name={name}
                    defaultValue={values[name] ?? ""}
                    required={!name.startsWith("storage_")}
                    autoComplete="off"
                    className={`${fieldClass} w-full px-2`}
                  />
                </label>
              ))}
            </fieldset>
          ),
        )}
        <Button type="submit" size="touch" disabled={pending || !online}>
          {pending ? "Saving…" : "Save loot"}
        </Button>
        {message && (
          <p role="status" className="text-sm text-muted-foreground">
            {message}
          </p>
        )}
      </form>
    </details>
  );
}
