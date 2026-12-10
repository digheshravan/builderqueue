"use client";

import { Bell, BellOff } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useTransition, useState } from "react";
import { setLaneReminder } from "./actions";

export interface LaneReminderState {
  jobKey: string | null;
  on: boolean;
}

/** Completion reminder switch for the upgrade running on one lane. */
export function ReminderToggle({
  laneId,
  state,
  telegramLinked,
  paused,
}: {
  laneId: string;
  state: LaneReminderState;
  telegramLinked: boolean;
  paused: boolean;
}) {
  const [on, setOn] = useOptimistic(state.on);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  if (!state.jobKey) return null;
  const jobKey = state.jobKey;

  return (
    <div className="mt-4 space-y-2 border-t border-border pt-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {on ? (
            <Bell aria-hidden className="size-4 shrink-0 text-primary" />
          ) : (
            <BellOff aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          )}
          <span id={`reminder-${laneId}`} className="text-sm font-medium">
            Completion reminder
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby={`reminder-${laneId}`}
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              setOn(!on);
              const result = await setLaneReminder(laneId, jobKey, !on);
              if (result.error) setError(result.error);
            })
          }
          className="relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border border-border bg-muted transition-colors duration-[var(--motion-quick)] outline-none focus-visible:ring-3 focus-visible:ring-ring disabled:opacity-60 aria-checked:border-primary aria-checked:bg-primary"
        >
          <span className="sr-only">{on ? "On" : "Off"}</span>
          <span
            aria-hidden
            className={`inline-block size-5 rounded-full bg-background shadow transition-transform duration-[var(--motion-quick)] ${on ? "translate-x-6" : "translate-x-1"}`}
          />
        </button>
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {error ??
          (!telegramLinked ? (
            <>
              <Link
                href="/settings#telegram"
                className="text-primary underline-offset-4 hover:underline"
              >
                Connect Telegram
              </Link>{" "}
              to get this reminder.
            </>
          ) : paused ? (
            <>
              All alerts are paused in{" "}
              <Link href="/settings" className="text-primary underline-offset-4 hover:underline">
                Settings
              </Link>
              .
            </>
          ) : on ? (
            "Telegram tells you when it finishes. During quiet hours it waits until they end."
          ) : (
            "No reminder for this upgrade. The next upgrade here reminds you again."
          ))}
      </p>
    </div>
  );
}
