"use client";

import { useActionState } from "react";
import { renameAccount, type RenameState } from "./actions";

const initial: RenameState = { status: "idle" };

export function RenameForm({ accountId, nickname }: { accountId: string; nickname: string }) {
  const [state, action, pending] = useActionState(renameAccount, initial);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="accountId" value={accountId} />
      <label className="sr-only" htmlFor={`nick-${accountId}`}>
        Nickname
      </label>
      <input
        id={`nick-${accountId}`}
        name="nickname"
        defaultValue={nickname}
        maxLength={40}
        className="w-40 rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-sm dark:border-zinc-700"
      />
      <button type="submit" disabled={pending} className="text-sm underline disabled:opacity-60">
        {pending ? "Saving…" : "Rename"}
      </button>
      {state.message && (
        <span
          className={state.status === "error" ? "text-xs text-red-600" : "text-xs text-zinc-500"}
        >
          {state.message}
        </span>
      )}
    </form>
  );
}
