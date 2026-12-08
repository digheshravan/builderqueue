"use client";
import type { Resource } from "@builderqueue/core";
import { formatDuration } from "@builderqueue/core/format";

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
import { useOnline } from "@/lib/use-online";
import { override, remove, reorder, type ActionState } from "./actions";
import { UpgradeLoot } from "./upgrade-loot";

export interface QueueRow {
  id: string;
  title: string;
  finish: string;
  asleep: boolean;
  stale: boolean;
  resource: Resource;
  balance: number | null;
  openLoot: boolean;
  cost: number;
  durationSec: number;
}

const iconButton =
  "flex size-touch shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-30";

export function QueueList({
  accountId,
  laneId,
  rows,
}: {
  accountId: string;
  laneId: string;
  rows: QueueRow[];
}) {
  const [shown, setShown] = useOptimistic(rows);
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const online = useOnline();
  const disabled = pending || !online;
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    // A short hold, so swiping past a handle still scrolls the page.
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function move(from: number, to: number) {
    if (!online || from < 0 || to < 0) return;
    const next = arrayMove(shown, from, to);
    start(async () => {
      setShown(next);
      try {
        const result = await reorder(
          laneId,
          next.map((row) => row.id),
        );
        setError(result.error);
      } catch {
        setError("Couldn't update the queue. Reconnect and try again.");
      }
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
    if (!online) return;
    start(async () => {
      setShown(shown.filter((r) => r.id !== id));
      try {
        setError((await remove(id)).error);
      } catch {
        setError("Couldn't update the queue. Reconnect and try again.");
      }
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
              <Row key={row.id} accountId={accountId} row={row} disabled={disabled}>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${row.title} up`}
                  disabled={i === 0 || disabled}
                  onClick={() => move(i, i - 1)}
                >
                  <ArrowUp className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Move ${row.title} down`}
                  disabled={i === shown.length - 1 || disabled}
                  onClick={() => move(i, i + 1)}
                >
                  <ArrowDown className="size-4" />
                </button>
                <button
                  type="button"
                  className={iconButton}
                  aria-label={`Remove ${row.title}`}
                  disabled={disabled}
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
        <p role="alert" className="mt-2 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function Row({
  accountId,
  row,
  children,
  disabled,
}: {
  accountId: string;
  row: QueueRow;
  children: React.ReactNode;
  disabled: boolean;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } =
    useSortable({ id: row.id, disabled });
  return (
    <li
      id={`queued-${row.id}`}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="scroll-mt-4 rounded-lg border border-border bg-card"
    >
      <div className="flex flex-wrap items-center gap-1 p-1">
        <button
          type="button"
          ref={setActivatorNodeRef}
          disabled={disabled}
          className={`${iconButton} cursor-grab touch-none`}
          aria-label={`Drag ${row.title}`}
          {...attributes}
          {...listeners}
        >
          <GripVertical className="size-4" />
        </button>
        <p className="min-w-24 flex-1 break-words text-sm font-medium">{row.title}</p>
        {children}
      </div>
      <div className="px-3 pb-2 text-xs text-muted-foreground">
        <p>
          {formatDuration(row.durationSec)} · Finishes {row.finish}
          {row.asleep && (
            <span className="text-indigo-600 dark:text-indigo-400"> · while you sleep</span>
          )}
        </p>
        {row.stale && (
          <p className="text-amber-700 dark:text-amber-400">
            Not available in your last export. It may already be started or done.
          </p>
        )}
        <div className="mt-2">
          <UpgradeLoot
            accountId={accountId}
            resource={row.resource}
            cost={row.cost}
            balance={row.balance}
            initiallyOpen={row.openLoot}
          />
        </div>
        <details className="mt-1">
          <summary className="min-h-touch cursor-pointer py-3 underline">
            Edit cost and time
          </summary>
          <OverrideForm key={`${row.cost}-${row.durationSec}`} row={row} />
        </details>
      </div>
    </li>
  );
}

function OverrideForm({ row }: { row: QueueRow }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(override, {});
  const online = useOnline();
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
        className={`${width} min-h-touch rounded-lg border border-input bg-background px-2 py-1 text-base`}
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
        disabled={pending || !online}
        className="min-h-touch rounded-lg border border-input px-3 disabled:opacity-60"
      >
        Save
      </button>
      {state.error && (
        <p role="alert" className="w-full text-destructive">
          {state.error}
        </p>
      )}
    </form>
  );
}
