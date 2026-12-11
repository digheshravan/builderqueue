"use client";

import { MAX_EXPORT_BYTES, formatLocal } from "@builderqueue/core";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState, type ChangeEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/form-styles";
import { VerifyVillage } from "@/components/verify-village";
import { useOnline } from "@/lib/use-online";
import { importAction, type ImportState } from "./actions";

const initial: ImportState = { status: "idle" };

export function ImportForm({ timezone }: { timezone: string }) {
  const [state, action, pending] = useActionState(importAction, initial);
  const online = useOnline();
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
      <form
        action={action}
        className="flex min-w-0 flex-col gap-4 rounded-2xl border border-border bg-card p-4 sm:p-5"
      >
        <div>
          <h2 className="text-lg font-medium">From your game</h2>
          <p id="export-help" className="mt-1 text-sm text-muted-foreground">
            In Clash of Clans, open Settings → More Settings → Data Export → Copy.
          </p>
        </div>
        <label htmlFor="export" className="text-sm font-medium">
          Paste the export
        </label>
        <textarea
          id="export"
          name="export"
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-describedby="export-help"
          rows={8}
          spellCheck={false}
          className={`${fieldClass} w-full resize-y font-mono sm:text-sm`}
          placeholder='{"tag":"#…","timestamp":…}'
        />
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-sm">
            <span className="sr-only">Upload export file</span>
            <input
              type="file"
              accept=".json,.txt,application/json,text/plain"
              onChange={onFile}
              className="min-h-touch max-w-full cursor-pointer text-sm file:mr-2 file:min-h-touch file:cursor-pointer file:rounded-lg file:border-0 file:bg-muted file:px-3 file:font-medium file:text-foreground"
            />
          </label>
          <Button
            type="submit"
            size="touch"
            disabled={pending || !online || text.trim() === ""}
            className="sm:ml-auto"
          >
            {pending ? "Importing…" : "Import"}
          </Button>
        </div>
        {fileError && (
          <p role="alert" className="text-sm text-destructive">
            {fileError}
          </p>
        )}
      </form>

      {state.status === "error" && (
        <div role="alert" className="rounded-xl border border-destructive/50 bg-card p-3 text-sm">
          <p className="font-medium text-destructive">{state.message}</p>
          {state.issues.length > 0 && (
            <ul className="mt-2 list-disc pl-5 font-mono text-xs [overflow-wrap:anywhere]">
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
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, [state]);
  const s = state.summary;
  const when = (t: number | null) => (t === null ? "idle" : formatLocal(t, timezone));
  return (
    <section
      aria-labelledby="import-result"
      className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5"
    >
      <h2 id="import-result" ref={heading} tabIndex={-1} className="font-medium">
        {state.created ? "Account added" : "Account updated"}
      </h2>
      <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Player tag</dt>
        <dd>{s.tag}</dd>
        <dt className="text-muted-foreground">Town Hall</dt>
        <dd>{s.thLevel ?? "unknown"}</dd>
        <dt className="text-muted-foreground">Exported</dt>
        <dd>{formatLocal(s.exportedAt, timezone)}</dd>
        <dt className="text-muted-foreground">Builders busy</dt>
        <dd>
          {s.busyBuilders} of {s.totalBuilders}
        </dd>
        {s.eventBuilder.busy && (
          <>
            <dt className="text-muted-foreground">Builder 7 (event)</dt>
            <dd>{when(s.eventBuilder.finishAt)}</dd>
          </>
        )}
        <dt className="text-muted-foreground">Laboratory</dt>
        <dd>{when(s.lab.finishAt)}</dd>
        <dt className="text-muted-foreground">Pet House</dt>
        <dd>{when(s.pet.finishAt)}</dd>
        <dt className="text-muted-foreground">Builder Base</dt>
        <dd>
          {s.builderBase.busy} of {s.builderBase.total} busy
        </dd>
        <dt className="text-muted-foreground">Star Laboratory</dt>
        <dd>{when(s.starLab.finishAt)}</dd>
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
        className={buttonVariants({ size: "touch", className: "mt-4" })}
      >
        Open village
      </Link>
      {state.created && (
        <div className="mt-4">
          <VerifyVillage key={s.tag} tag={s.tag} />
        </div>
      )}
    </section>
  );
}
