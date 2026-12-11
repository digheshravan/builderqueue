"use client";

import { useActionState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass, labelClass } from "@/components/ui/form-styles";
import { useOnline } from "@/lib/use-online";
import {
  connectTelegram,
  deleteMyAccount,
  disconnectTelegram,
  saveBuilderCount,
  saveSettings,
  type SaveState,
} from "./actions";
import { TimezonePicker } from "./timezone-picker";

const initial: SaveState = { status: "idle" };

function Status({ state }: { state: SaveState }) {
  if (state.status === "idle") return null;
  return (
    <p
      role={state.status === "error" ? "alert" : "status"}
      className={`text-sm ${state.status === "error" ? "text-destructive" : "text-muted-foreground"}`}
    >
      {state.message}
    </p>
  );
}

export interface SettingsValues {
  timezone: string;
  sleepStart: string;
  sleepEnd: string;
  wakeBufferMin: number;
  warnHours: number;
  warnKinds: string[];
  quiet: boolean;
}

export function SettingsForm({
  values,
  zones,
  sleepIcon,
}: {
  values: SettingsValues;
  zones: string[];
  sleepIcon: ReactNode;
}) {
  const [state, action, pending] = useActionState(saveSettings, initial);
  const online = useOnline();
  return (
    <form
      key={JSON.stringify(values)}
      action={action}
      className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <fieldset aria-labelledby="sleep-title" className="space-y-3">
        <h2 id="sleep-title" className="flex items-center gap-3 text-lg font-medium">
          {sleepIcon} Quiet hours
        </h2>
        <p className="text-sm text-muted-foreground">
          No reminders in this range. Upgrades that finish during it are sent when it ends, plus the
          wake buffer.
        </p>
        <TimezonePicker initial={values.timezone} zones={zones} />
        <div className="grid grid-cols-2 gap-3">
          <label className={labelClass}>
            Quiet from
            <input
              type="time"
              name="sleepStart"
              required
              defaultValue={values.sleepStart}
              className={fieldClass}
            />
          </label>
          <label className={labelClass}>
            Quiet until
            <input
              type="time"
              name="sleepEnd"
              required
              defaultValue={values.sleepEnd}
              className={fieldClass}
            />
          </label>
        </div>
        <label className={labelClass}>
          Wake buffer (minutes)
          <input
            type="number"
            name="wakeBufferMin"
            min={0}
            max={240}
            required
            defaultValue={values.wakeBufferMin}
            className={`${fieldClass} w-32`}
          />
        </label>
      </fieldset>

      <fieldset aria-labelledby="alerts-title" className="space-y-3 border-t border-border pt-4">
        <h2 id="alerts-title" className="text-lg font-medium">
          Upgrade alerts
        </h2>
        <label className={labelClass}>
          Warn ahead (hours)
          <input
            type="number"
            name="warnHours"
            min={1}
            max={72}
            required
            defaultValue={values.warnHours}
            className={`${fieldClass} w-32`}
          />
        </label>
        <fieldset className="divide-y divide-border">
          <legend className="mb-1 text-sm font-medium">Also warn before these lanes finish</legend>
          {Object.entries({
            lab: "Laboratory",
            pet: "Pet House",
            bb_builder: "Builder Base builders",
            bb_lab: "Star Laboratory",
          }).map(([kind, label]) => (
            <label
              className="flex min-h-touch cursor-pointer items-center justify-between gap-3 text-sm"
              key={kind}
            >
              {label}
              <input
                type="checkbox"
                name="warnKinds"
                value={kind}
                defaultChecked={values.warnKinds.includes(kind)}
                className="size-5 accent-primary"
              />
            </label>
          ))}
        </fieldset>
        <label className="flex min-h-touch cursor-pointer items-center justify-between gap-3 border-t border-border text-sm">
          Pause all alerts
          <input
            type="checkbox"
            name="quiet"
            defaultChecked={values.quiet}
            className="size-5 accent-primary"
          />
        </label>
      </fieldset>

      <Button type="submit" size="touch" disabled={pending || !online}>
        {pending ? "Saving…" : "Save settings"}
      </Button>
      <Status state={state} />
    </form>
  );
}

export function BuilderCountForm({
  accountId,
  count,
  running,
}: {
  accountId: string;
  count: number;
  running: number;
}) {
  const [state, action, pending] = useActionState(saveBuilderCount, initial);
  const online = useOnline();
  return (
    <form key={count} action={action} className="space-y-2">
      <input type="hidden" name="accountId" value={accountId} />
      <div className="flex flex-wrap items-end gap-2">
        <label className={labelClass}>
          Builder count ({running} busy)
          <input
            type="number"
            name="count"
            min={Math.max(1, running)}
            max={20}
            required
            defaultValue={count}
            className={`${fieldClass} w-24`}
          />
        </label>
        <Button type="submit" variant="outline" size="touch" disabled={pending || !online}>
          Save builder count
        </Button>
      </div>
      <Status state={state} />
    </form>
  );
}

export function ConnectTelegramForm() {
  const online = useOnline();
  return (
    <form action={connectTelegram}>
      <Button type="submit" size="touch" disabled={!online}>
        Connect Telegram
      </Button>
    </form>
  );
}

export function DisconnectTelegramForm() {
  const [state, action, pending] = useActionState(disconnectTelegram, initial);
  const online = useOnline();
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" variant="outline" size="touch" disabled={pending || !online}>
        {pending ? "Disconnecting…" : "Disconnect Telegram"}
      </Button>
      <Status state={state} />
    </form>
  );
}

export function DeleteAccountForm() {
  const [state, action, pending] = useActionState(deleteMyAccount, initial);
  const online = useOnline();
  return (
    <form action={action} className="space-y-3">
      <label className={labelClass}>
        Type DELETE to confirm
        <input
          name="confirm"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          pattern="DELETE"
          className={fieldClass}
        />
      </label>
      <Button type="submit" variant="destructive" size="touch" disabled={pending || !online}>
        {pending ? "Deleting…" : "Delete my account"}
      </Button>
      <Status state={state} />
    </form>
  );
}
