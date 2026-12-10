"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/form-styles";
import { useOnline } from "@/lib/use-online";
import { renameAccount, type RenameState } from "./actions";

const initial: RenameState = { status: "idle" };

export function RenameForm({ accountId, nickname }: { accountId: string; nickname: string }) {
  const [state, action, pending] = useActionState(renameAccount, initial);
  const online = useOnline();
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="accountId" value={accountId} />
      <label className="sr-only" htmlFor={`nick-${accountId}`}>
        Nickname
      </label>
      <input
        id={`nick-${accountId}`}
        name="nickname"
        defaultValue={nickname}
        maxLength={40}
        className={`${fieldClass} w-40`}
      />
      <Button type="submit" disabled={pending || !online} variant="outline" size="touch">
        {pending ? "Saving…" : "Rename"}
      </Button>
      {state.message && (
        <span
          role="status"
          className={
            state.status === "error" ? "text-xs text-destructive" : "text-xs text-muted-foreground"
          }
        >
          {state.message}
        </span>
      )}
    </form>
  );
}
