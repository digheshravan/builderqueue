"use client";

import { Button } from "@/components/ui/button";
import { useOnline } from "@/lib/use-online";
import { useActionState } from "react";
import { addToQueue, type ActionState } from "../actions";

interface Props {
  accountId: string;
  laneId: string;
  base: "home" | "builder";
  itemId: number;
  targetLevel: number;
  label: string;
}

export function AddButton({ label, ...fields }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addToQueue, {});
  const online = useOnline();
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <Button type="submit" disabled={pending || !online} aria-label={label} size="touch">
        {pending ? "Planning…" : "Plan upgrade"}
      </Button>
      {state.error && (
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
