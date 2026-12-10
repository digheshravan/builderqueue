"use client";

import { Trash2 } from "lucide-react";
import { useState, useTransition } from "react";
import { deleteAccount } from "@/app/accounts/actions";
import { Button } from "@/components/ui/button";

/** Two-step delete: the first press asks, the second removes the village and its plan. */
export function DeleteVillageButton({ accountId, name }: { accountId: string; name: string }) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="touch"
        aria-label={`Delete village: ${name}`}
        className="text-muted-foreground hover:text-destructive"
        onClick={() => setConfirming(true)}
      >
        <Trash2 aria-hidden /> Delete
      </Button>
    );
  }

  return (
    <div
      role="group"
      aria-label={`Confirm deleting ${name}`}
      className="flex flex-wrap items-center gap-2"
    >
      <p className="text-sm text-muted-foreground">
        Delete {name} with its queue and reminders? This can’t be undone.
      </p>
      <Button
        type="button"
        variant="destructive"
        size="touch"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await deleteAccount(accountId);
            if (result.status === "error") setError(result.message ?? "Couldn't delete.");
          })
        }
      >
        {pending ? "Deleting…" : "Delete village"}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="touch"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </Button>
      {error && (
        <p role="alert" className="w-full text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
