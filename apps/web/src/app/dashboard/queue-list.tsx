"use client";
import type { LaneKind, Resource } from "@builderqueue/core";
import { formatDuration, formatLocal } from "@builderqueue/core/format";
import { scheduleLane } from "@builderqueue/core/schedule";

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
import { Illustration } from "./station-illustration";
import { currentTone, priorityTones, Timeline } from "./timeline";
import type { UpgradeArt } from "./upgrade-art";
import { UpgradeLoot } from "./upgrade-loot";

export interface QueueRow {
  id: string;
  title: string;
  art: UpgradeArt | null;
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
  lane,
  rows,
  now,
  timezone,
  ongoing,
}: {
  accountId: string;
  lane: { id: string; kind: LaneKind; slot: number };
  rows: QueueRow[];
  now: number;
  timezone: string;
  ongoing: { title: string; endAt: number } | null;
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
          lane.id,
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

  const { segments } = scheduleLane(
    { kind: lane.kind, slot: lane.slot, finishAt: ongoing?.endAt ?? null, queue: shown },
    now,
  );
  const bars = [
    ...(ongoing
      ? [
          {
            startAt: now,
            endAt: ongoing.endAt,
            label: `Ongoing · ${ongoing.title}`,
            color: currentTone.bar,
          },
        ]
      : []),
    ...segments.map(({ startAt, endAt, item }, index) => ({
      startAt,
      endAt,
      label: `Priority ${index + 1} · ${item.title}`,
      color: priorityTones[index]?.bar ?? priorityTones[0]!.bar,
    })),
  ];
  if (bars.length === 0 && !error) return null;

  return (
    <div aria-busy={pending} className="space-y-3">
      <Timeline bars={bars} />
      <DndContext
        id={`queue-${lane.id}`}
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={drop}
      >
        <SortableContext items={shown.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col gap-2" aria-label="Upgrade priorities">
            {segments.map(({ item: row, startAt, endAt }, i) => (
              <Row
                key={row.id}
                accountId={accountId}
                row={row}
                disabled={disabled}
                priority={i + 1}
                starts={formatLocal(startAt, timezone)}
                finishes={formatLocal(endAt, timezone)}
              >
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
  priority,
  starts,
  finishes,
}: {
  accountId: string;
  row: QueueRow;
  children: React.ReactNode;
  disabled: boolean;
  priority: number;
  starts: string;
  finishes: string;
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
      <div className="flex flex-wrap items-start gap-1 p-2">
        <div className="flex min-w-40 flex-1 items-center gap-2">
          <Illustration key={row.art?.src} art={row.art} variant="comparison" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span
                className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${priorityTones[priority - 1]?.label ?? priorityTones[0]!.label}`}
              >
                Priority {priority}
              </span>
              <span className="text-xs tabular-nums text-muted-foreground">
                {formatDuration(row.durationSec)}
              </span>
            </div>
            <p className="break-words text-sm font-medium">{row.title}</p>
          </div>
        </div>
        <div className="ml-auto flex shrink-0 items-center">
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
          {children}
        </div>
      </div>
      <div className="px-3 pb-2 text-xs text-muted-foreground">
        <dl className="grid grid-cols-2 gap-2 tabular-nums">
          <div className="min-w-0">
            <dt>Starts</dt>
            <dd className="break-words font-medium text-foreground">{starts}</dd>
          </div>
          <div className="min-w-0">
            <dt>Finishes</dt>
            <dd className="break-words font-medium text-foreground">{finishes}</dd>
          </div>
        </dl>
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
