"use client";
import type { LootEstimate } from "@builderqueue/core";
import { formatCompact } from "@builderqueue/core/format";

import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Trash2 } from "lucide-react";
import { useActionState, useOptimistic, useState, useTransition } from "react";
import { override, remove, reorder, type ActionState } from "./actions";

export interface QueueRow {
  id: string;
  title: string;
  detail: string;
  finish: string;
  asleep: boolean;
  stale: boolean;
  estimate?: LootEstimate;
  cost: number;
  durationSec: number;
}

const iconButton =
  "flex size-9 shrink-0 items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 disabled:opacity-30 dark:hover:bg-zinc-800";

export function QueueList({ laneId, rows }: { laneId: string; rows: QueueRow[] }) {
  const [shown, setShown] = useOptimistic(rows);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // A short hold, so swiping past a handle still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function move(from: number, to: number) {
    const next = arrayMove(shown, from, to);
    start(async () => {
      setShown(next);
      const result = await reorder(
        laneId,
        next.map((r) => r.id),
      );
      setError(result.error);
    });
  }

  function drop({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    move(
      shown.findIndex((r) => r.id === active.id),
      shown.findIndex((r) => r.id === over.id),
    );
  }

  function discard(id: string) {
    start(async () => {
      setShown(shown.filter((r) => r.id !== id));
      setError((await remove(id)).error);
    });
  }

  return (
    <div aria-busy={pending}>
      <DndContext
        id={`queue-${laneId}`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={drop}
      >
        <SortableContext items={shown.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2">
            {shown.map((row, i) => (
              <Row key={row.id} row={row}>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${row.title} up`}
                  disabled={i === 0 || pending}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${row.title} down`}
                  disabled={i === shown.length - 1 || pending}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Remove ${row.title}`}
                  disabled={pending}
                  onClick={() => discard(row.id)}
                >
                  <Trash2 className="size-4" />
                </button>
              </Row>
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

function Row({ row, children }: { row: QueueRow; children: React.ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } =
    useSortable({ id: row.id });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="rounded-md border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950"
    >
      <div className="flex items-center gap-1 p-1">
        <button
          type="button"
          ref={setActivatorNodeRef}
          className={`${iconButton} cursor-grab touch-none`}
          aria-label={`Drag ${row.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <p className="min-w-0 flex-1 truncate text-sm font-medium">{row.title}</p>
        {children}
      </div>
      <div className="px-3 pb-2 text-xs text-zinc-600 dark:text-zinc-400">
        <p>{row.detail}</p>
        <p>
          Finishes {row.finish}
          {row.asleep && (
            <span className="text-indigo-600 dark:text-indigo-400"> · while you sleep</span>
          )}
        </p>
        {row.estimate && (
          <p className={row.estimate.status === "green" ? "text-emerald-700 dark:text-emerald-400" : row.estimate.status === "amber" ? "text-amber-700 dark:text-amber-400" : "text-red-700 dark:text-red-400"}>
            Projected {formatCompact(row.estimate.projected)}
            {row.estimate.shortfall > 0 ? ` · Short ${formatCompact(row.estimate.shortfall)}` : " · Enough loot"}
            {row.estimate.neededRate ? ` · Farm ~${formatCompact(row.estimate.neededRate)}/day` : ""}
            {row.estimate.exceedsCapacity ? " · Exceeds capacity" : ""}
          </p>
        )}
        {row.stale && (
          <p className="text-amber-700 dark:text-amber-400">
            Not available in your last export. It may already be started or done.
          </p>
        )}
        <details className="mt-1">
          <summary className="cursor-pointer underline">Edit cost and time</summary>
          <OverrideForm key={`${row.cost}-${row.durationSec}`} row={row} />
        </details>
      </div>
    </li>
  );
}

function OverrideForm({ row }: { row: QueueRow }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(override, {});
  const minutes = Math.floor(row.durationSec / 60);
  const field = (name: string, label: string, value: number, width: string) => (
    <label className="flex flex-col gap-1">
      {label}
      <input
        name={name}
        type="number"
        min={0}
        required
        defaultValue={value}
        className={`${width} rounded-md border border-zinc-300 bg-transparent px-2 py-1 text-base dark:border-zinc-700`}
      />
    </label>
  );
  return (
    <form action={action} className="mt-2 flex flex-wrap items-end gap-2">
      <input type="hidden" name="id" value={row.id} />
      {field("cost", "Cost", row.cost, "w-36")}
      {field("days", "Days", Math.floor(minutes / 1440), "w-16")}
      {field("hours", "Hours", Math.floor(minutes / 60) % 24, "w-16")}
      {field("minutes", "Min", minutes % 60, "w-16")}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md border border-zinc-300 px-3 py-1.5 disabled:opacity-60 dark:border-zinc-700"
      >
        Save
      </button>
      {state.error && (
        <p role="alert" className="w-full text-red-600">
          {state.error}
        </p>
      )}
    </form>
  );
}
