"use client";

import { useActionState } from "react";
import { addToQueue, type ActionState } from "../actions";

interface Props {
  accountId: string;
  laneId: string;
  itemId: number;
  targetLevel: number;
  label: string;
}

export function AddButton({ label, ...fields }: Props) {
  const [state, action, pending] = useActionState<ActionState, FormData>(addToQueue, {});
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button
        type="submit"
        disabled={pending}
        aria-label={label}
        className="rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Adding…" : "Add"}
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
