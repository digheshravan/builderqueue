"use client";

import { useActionState } from "react";
import { disconnectTelegram, saveBuilderCount, saveSettings, type SaveState } from "./actions";

const initial: SaveState = { status: "idle" };
const input =
  "rounded-md border border-zinc-300 bg-transparent px-3 py-2 text-base dark:border-zinc-700";
const button =
  "rounded-md bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900";

function Status({ state }: { state: SaveState }) {
  if (state.status === "idle") return null;
  return (
    <p role="status" className={`text-sm ${state.status === "error" ? "text-red-600" : ""}`}>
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

export function SettingsForm({ values, zones }: { values: SettingsValues; zones: string[] }) {
  const [state, action, pending] = useActionState(saveSettings, initial);
  // React resets a form after its action; the key re-seeds it with the saved values.
  return (
    <form key={JSON.stringify(values)} action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Timezone
        <input name="timezone" list="zones" defaultValue={values.timezone} className={input} />
        <datalist id="zones">
          {zones.map((z) => (
            <option key={z} value={z} />
          ))}
        </datalist>
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 text-sm">
          Sleep from
          <input
            type="time"
            name="sleepStart"
            required
            defaultValue={values.sleepStart}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Sleep until
          <input
            type="time"
            name="sleepEnd"
            required
            defaultValue={values.sleepEnd}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Wake buffer (minutes)
          <input
            type="number"
            name="wakeBufferMin"
            min={0}
            max={240}
            required
            defaultValue={values.wakeBufferMin}
            className={input}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Warn ahead (hours)
          <input
            type="number"
            name="warnHours"
            min={1}
            max={72}
            required
            defaultValue={values.warnHours}
            className={input}
          />
        </label>
      </div>
      <fieldset>
        <legend>Also warn before these lanes finish</legend>
        {Object.entries({ lab: "Laboratory", pet: "Pet House", bb_builder: "Builder Base" }).map(
          ([kind, label]) => (
            <label className="flex gap-2" key={kind}>
              <input
                type="checkbox"
                name="warnKinds"
                value={kind}
                defaultChecked={values.warnKinds.includes(kind)}
              />
              {label}
            </label>
          ),
        )}
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="quiet" defaultChecked={values.quiet} className="size-5" />
        Quiet: pause all alerts
      </label>
      <button type="submit" disabled={pending} className={`${button} self-start`}>
        Save settings
      </button>
      <Status state={state} />
    </form>
  );
}

export function BuilderCountForm({
  accountId,
  nickname,
  count,
  running,
}: {
  accountId: string;
  nickname: string;
  count: number;
  running: number;
}) {
  const [state, action, pending] = useActionState(saveBuilderCount, initial);
  return (
    <form key={count} action={action} className="flex flex-wrap items-end gap-3">
      <input type="hidden" name="accountId" value={accountId} />
      <label className="flex flex-col gap-1 text-sm">
        {nickname}: builders ({running} busy)
        <input
          type="number"
          name="count"
          min={Math.max(1, running)}
          max={20}
          required
          defaultValue={count}
          className={`${input} w-28`}
        />
      </label>
      <button type="submit" disabled={pending} className={button}>
        Save
      </button>
      <Status state={state} />
    </form>
  );
}

export function DisconnectTelegramForm() {
  const [state, action, pending] = useActionState(disconnectTelegram, initial);
  return (
    <form action={action} className="space-y-2">
      <button type="submit" disabled={pending} className="text-sm underline disabled:opacity-60">
        {pending ? "Disconnecting…" : "Disconnect Telegram"}
      </button>
      <Status state={state} />
    </form>
  );
}
