"use client";

import { MAX_EXPORT_BYTES, formatLocal } from "@builderqueue/core";
import Link from "next/link";
import { useActionState, useState, type ChangeEvent } from "react";
import { importAction, type ImportState } from "./actions";

const initial: ImportState = { status: "idle" };

export function ImportForm({ timezone }: { timezone: string }) {
  const [state, action, pending] = useActionState(importAction, initial);
  const [text, setText] = useState("");
  const [fileError, setFileError] = useState<string | null>(null);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    setFileError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_EXPORT_BYTES) {
      setFileError("That file is larger than 1 MB.");
      return;
    }
    try {
      setText(await file.text());
    } catch {
      setFileError("Couldn't read the file. Choose it again or paste the export.");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-3">
        <label htmlFor="export" className="text-sm font-medium">
          Paste the export (Settings → More Settings → Data Export → Copy)
        </label>
        <textarea
          id="export"
          name="export"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={8}
          spellCheck={false}
          className="rounded-md border border-zinc-300 bg-transparent p-3 font-mono text-xs dark:border-zinc-700"
          placeholder='{"tag":"#…","timestamp":…}'
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            <span className="sr-only">Upload export file</span>
            <input
              type="file"
              accept=".json,.txt,application/json,text/plain"
              onChange={onFile}
              className="text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={pending || text.trim() === ""}
            className="ml-auto rounded-md bg-zinc-900 px-4 py-2 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {pending ? "Importing…" : "Import"}
          </button>
        </div>
        {fileError && (
          <p role="alert" className="text-sm text-red-600">
            {fileError}
          </p>
        )}
      </form>

      {state.status === "error" && (
        <div
          role="alert"
          className="rounded-md border border-red-300 p-3 text-sm dark:border-red-800"
        >
          <p className="font-medium text-red-700 dark:text-red-400">{state.message}</p>
          {state.issues.length > 0 && (
            <ul className="mt-2 list-disc pl-5 font-mono text-xs">
              {state.issues.map((issue) => (
                <li key={issue}>{issue}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {state.status === "ok" && <ImportResult state={state} timezone={timezone} />}
    </div>
  );
}

function ImportResult({
  state,
  timezone,
}: {
  state: Extract<ImportState, { status: "ok" }>;
  timezone: string;
}) {
  const s = state.summary;
  const when = (t: number | null) => (t === null ? "idle" : formatLocal(t, timezone));
  return (
    <section className="rounded-md border border-zinc-200 p-4 dark:border-zinc-800">
      <h2 className="font-semibold">{state.created ? "Account added" : "Account updated"}</h2>
      <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-zinc-500">Player tag</dt>
        <dd>{s.tag}</dd>
        <dt className="text-zinc-500">Town Hall</dt>
        <dd>{s.thLevel ?? "unknown"}</dd>
        <dt className="text-zinc-500">Exported</dt>
        <dd>{formatLocal(s.exportedAt, timezone)}</dd>
        <dt className="text-zinc-500">Builders busy</dt>
        <dd>
          {s.busyBuilders} of {s.totalBuilders}
        </dd>
        <dt className="text-zinc-500">Laboratory</dt>
        <dd>{when(s.lab.finishAt)}</dd>
        <dt className="text-zinc-500">Pet House</dt>
        <dd>{when(s.pet.finishAt)}</dd>
        <dt className="text-zinc-500">Builder Base</dt>
        <dd>
          {s.builderBase.busy} of {s.builderBase.total} busy
        </dd>
      </dl>
      {state.diff && (
        <p className="mt-3 text-sm" role="status">
          {state.diff.completed.length} completed · {state.diff.started.length} started ·{" "}
          {state.diff.boosted.length} boosted · {state.diff.newUnplanned.length} unplanned
        </p>
      )}
      {state.warnings.length > 0 && (
        <div className="mt-3 text-sm">
          <p className="font-medium text-amber-700 dark:text-amber-400">Warnings</p>
          <ul className="list-disc pl-5">
            {state.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <Link
        href={`/dashboard?account=${state.accountId}`}
        className="mt-4 inline-block text-sm underline"
      >
        Go to the dashboard
      </Link>
    </section>
  );
}
