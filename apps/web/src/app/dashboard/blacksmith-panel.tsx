"use client";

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
import type { EquipmentPlan, Ore, OreBalances, OreCost } from "@builderqueue/core";
import { MAX_EQUIPMENT_PRIORITIES } from "@builderqueue/core/equipment-limit";
import { ArrowDown, ArrowUp, Gem, GripVertical, Pencil, Plus, Trash2 } from "lucide-react";
import {
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { Button } from "@/components/ui/button";
import { PictureSelect } from "@/components/ui/picture-select";
import { fieldClass } from "@/components/ui/form-styles";
import { useOnline } from "@/lib/use-online";
import { changeBlacksmith, type BlacksmithOperation } from "./blacksmith-action";
import { Illustration } from "./station-illustration";
import type { UpgradeArt } from "./upgrade-art";

export type BlacksmithView = EquipmentPlan & {
  revision: number;
  balances: OreBalances;
  art: Record<number, UpgradeArt | null>;
  heroArt: Record<string, UpgradeArt | null>;
};

const labels: Record<Ore, string> = {
  shiny: "Shiny Ore",
  glowy: "Glowy Ore",
  starry: "Starry Ore",
};
const ores = Object.keys(labels) as Ore[];
const format = new Intl.NumberFormat("en-US");
const panel = "min-w-0 space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-5";

export function BlacksmithPanel({ view, accountId }: { view: BlacksmithView; accountId: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState<number | null>(null);
  const [pickerEpoch, setPickerEpoch] = useState(0);
  const [pending, run] = useTransition();
  const [message, setMessage] = useState("");
  const [pickerError, setPickerError] = useState("");
  const online = useOnline();
  const disabled = pending || !online;
  const first = view.queue[0];
  const atLimit = view.queue.length >= MAX_EQUIPMENT_PRIORITIES;
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  function save(operation: BlacksmithOperation, inPicker = false) {
    if (disabled) return;
    run(async () => {
      const feedback = inPicker ? setPickerError : setMessage;
      feedback("");
      try {
        const problem = await changeBlacksmith(accountId, view.revision, operation);
        if (problem) feedback(problem);
        else if (inPicker) dialog.current?.close();
        else feedback(operation.kind === "balances" ? "Ore balances saved." : "Priorities saved.");
      } catch {
        feedback("Couldn't save. Check your connection and try again.");
      }
    });
  }

  function openPicker(item: number | null) {
    setEditing(item);
    setPickerError("");
    setPickerEpoch((epoch) => epoch + 1);
    dialog.current?.showModal();
  }

  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= view.queue.length || from === to) return;
    save({ kind: "reorder", ids: arrayMove(view.queue, from, to).map(({ id }) => id) });
  }

  function drop({ active, over }: DragEndEvent) {
    if (!over) return;
    move(
      view.queue.findIndex(({ id }) => id === active.id),
      view.queue.findIndex(({ id }) => id === over.id),
    );
  }

  function updateBalances(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (ore: Ore) => {
      const input = String(data.get(ore) ?? "").trim();
      return input === "" ? null : Number(input);
    };
    save({
      kind: "balances",
      balances: { shiny: value("shiny"), glowy: value("glowy"), starry: value("starry") },
    });
  }

  return (
    <>
      <article id="station-current" className={panel}>
        <div>
          <h3 className="text-lg font-semibold">Ore reserves</h3>
          <p className="text-sm text-muted-foreground">Blacksmith level {view.blacksmith}</p>
        </div>
        <form key={JSON.stringify(view.balances)} onSubmit={updateBalances} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-3">
            {ores.map((ore) => (
              <label key={ore} className="min-w-0 space-y-1 text-sm">
                <span className="block font-medium">{labels[ore]}</span>
                <input
                  name={ore}
                  type="number"
                  min={0}
                  max={2147483647}
                  inputMode="numeric"
                  placeholder="Not set"
                  defaultValue={view.balances[ore] ?? ""}
                  className={`${fieldClass} w-full tabular-nums`}
                />
                <span className="block text-xs text-muted-foreground">
                  {view.capacity
                    ? `Max ${format.format(view.capacity[ore])}`
                    : "Capacity unavailable"}
                </span>
              </label>
            ))}
          </div>
          <Button type="submit" variant="outline" size="touch" disabled={disabled}>
            Update all balances
          </Button>
        </form>
        <section
          aria-labelledby="blacksmith-priorities-title"
          className="space-y-2 border-t border-border pt-4"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h4 id="blacksmith-priorities-title" className="font-semibold">
              Priority order
            </h4>
            <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {view.queue.length} / {MAX_EQUIPMENT_PRIORITIES}
            </p>
          </div>
          {atLimit && (
            <p className="text-xs text-muted-foreground">
              Remove or complete a priority to add another.
            </p>
          )}
          {view.queue.length === 0 && (
            <p className="text-sm text-muted-foreground">No priorities yet.</p>
          )}
          {view.queue.length > 0 && (
            <DndContext
              id="blacksmith-priorities"
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={drop}
            >
              <SortableContext
                items={view.queue.map(({ id }) => id)}
                strategy={verticalListSortingStrategy}
              >
                <ol className="space-y-2" aria-label="Equipment priority order" aria-busy={pending}>
                  {view.queue.map((row, index) => (
                    <PriorityRow
                      key={row.id}
                      id={row.id}
                      name={row.name}
                      target={row.target}
                      index={index}
                      disabled={disabled}
                    >
                      <Button
                        type="button"
                        variant="ghost"
                        size="touch-icon"
                        disabled={disabled || index === 0}
                        aria-label={`Move ${row.name} up`}
                        onClick={() => move(index, index - 1)}
                      >
                        <ArrowUp />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="touch-icon"
                        disabled={disabled || index === view.queue.length - 1}
                        aria-label={`Move ${row.name} down`}
                        onClick={() => move(index, index + 1)}
                      >
                        <ArrowDown />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="touch-icon"
                        disabled={!view.options.some(({ id }) => id === row.id)}
                        aria-label={`Edit ${row.name} target`}
                        title="Edit target"
                        onClick={() => openPicker(row.id)}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="touch-icon"
                        disabled={disabled}
                        aria-label={`Remove ${row.name}`}
                        title="Remove priority"
                        onClick={() => save({ kind: "remove", id: row.id })}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </PriorityRow>
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
        </section>
      </article>

      <article id="station-next" className={`${panel} lg:col-span-2`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-semibold">Next upgrade</h3>
            <p className="text-sm text-muted-foreground">Blacksmith equipment priorities</p>
          </div>
          <Button type="button" size="touch" disabled={atLimit} onClick={() => openPicker(null)}>
            <Plus aria-hidden /> Add equipment upgrade
          </Button>
        </div>
        {first ? (
          <div className="space-y-3 rounded-xl border border-border bg-background p-3">
            <div className="flex items-center gap-3">
              <Illustration art={view.art[first.id] ?? null} variant="comparison" />
              <div>
                <p className="text-xs text-muted-foreground">Priority #1</p>
                <h4 className="text-xl font-semibold">{first.name}</h4>
                <p className="text-sm text-muted-foreground">
                  {first.current === null
                    ? `Target level ${first.target}`
                    : `Level ${first.current} → ${first.target}`}
                </p>
              </div>
            </div>
            <OreGoal
              goal={first.goal}
              nextCost={first.nextCost}
              balances={view.balances}
              capacity={view.capacity}
            />
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Add a level goal for the equipment you want to upgrade first.
          </p>
        )}
        <dialog
          ref={dialog}
          aria-labelledby="blacksmith-picker-title"
          className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-border bg-card p-0 text-foreground backdrop:bg-black/55"
        >
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 id="blacksmith-picker-title" className="text-lg font-semibold">
                {editing === null ? "Add equipment upgrade" : "Edit equipment target"}
              </h3>
              <Button
                type="button"
                size="touch"
                variant="ghost"
                onClick={() => dialog.current?.close()}
              >
                Close
              </Button>
            </div>
            <EquipmentPicker
              key={pickerEpoch}
              options={view.options.filter(({ id }) =>
                editing === null ? !view.queue.some((row) => row.id === id) : editing === id,
              )}
              art={view.art}
              heroArt={view.heroArt}
              container={dialog}
              defaultTarget={view.queue.find(({ id }) => id === editing)?.target}
              unsupported={view.unsupported}
              disabled={disabled}
              onSave={(id, target) => save({ kind: "target", id, target }, true)}
            />
            {pickerError && (
              <p role="alert" className="text-sm text-destructive">
                {pickerError}
              </p>
            )}
          </div>
        </dialog>
      </article>
    </>
  );
}

function OreGoal({
  goal,
  nextCost,
  balances,
  capacity,
}: {
  goal: OreCost | null;
  nextCost: OreCost | null;
  balances: OreBalances;
  capacity: OreCost | null;
}) {
  if (!goal)
    return (
      <p className="text-sm text-muted-foreground">
        This target is unavailable in your latest export.
      </p>
    );
  const staged = !!capacity && ores.some((ore) => goal[ore] > capacity[ore]);
  const cost = staged && nextCost ? nextCost : goal;
  const needed = ores.filter((ore) => cost[ore] > 0);
  const ready = needed.every((ore) => balances[ore] !== null && balances[ore] >= cost[ore]);
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        {ready
          ? staged
            ? "Next level ready in game"
            : "Ready in game"
          : staged
            ? "Ore needed for the next level"
            : "Ore goal"}
      </p>
      <dl className="grid gap-2 sm:grid-cols-3">
        {needed.map((ore) => (
          <div key={ore} className="rounded-lg border border-border p-2">
            <dt className="text-xs text-muted-foreground">{labels[ore]}</dt>
            <dd className="font-semibold tabular-nums">{format.format(cost[ore])} needed</dd>
            <dd className="text-xs text-muted-foreground">
              {balances[ore] === null
                ? "Balance not set"
                : `${format.format(Math.max(0, cost[ore] - balances[ore]))} left`}
            </dd>
          </div>
        ))}
      </dl>
      {staged && (
        <p className="text-xs text-muted-foreground">
          Full goal exceeds storage. Upgrade in steps. Full goal: {costLabel(goal)}.
        </p>
      )}
    </div>
  );
}

function costLabel(cost: OreCost) {
  return ores
    .filter((ore) => cost[ore] > 0)
    .map((ore) => `${format.format(cost[ore])} ${labels[ore]}`)
    .join(" · ");
}

const rarityOrder: Readonly<Record<string, number>> = { Legendary: 0, Epic: 1, Common: 2 };
const rarityColor: Readonly<Record<string, string>> = {
  Legendary: "text-amber-700 dark:text-amber-300",
  Epic: "text-violet-700 dark:text-violet-300",
  Common: "text-sky-700 dark:text-sky-300",
};
function rank(rarity: string) {
  return rarityOrder[rarity] ?? Number.MAX_SAFE_INTEGER;
}

function EquipmentPicker({
  options,
  art,
  heroArt,
  container,
  defaultTarget,
  unsupported,
  disabled,
  onSave,
}: {
  options: EquipmentPlan["options"];
  art: BlacksmithView["art"];
  heroArt: BlacksmithView["heroArt"];
  container: RefObject<HTMLDialogElement | null>;
  defaultTarget?: number;
  unsupported: number[];
  disabled: boolean;
  onSave: (id: number, target: number) => void;
}) {
  const [hero, setHero] = useState("");
  const [rarity, setRarity] = useState("");
  const [ore, setOre] = useState<Ore | "">("");
  const [itemId, setItemId] = useState<number | null>(null);
  const [target, setTarget] = useState<number | undefined>(defaultTarget);
  const items = options
    .filter(
      (item) =>
        (!hero || item.hero === hero) &&
        (!rarity || item.rarity === rarity) &&
        (!ore || item.targets.some(({ cost }) => cost[ore] > 0)),
    )
    .sort((a, b) => rank(a.rarity) - rank(b.rarity) || a.name.localeCompare(b.name));
  const current = items.find(({ id }) => id === itemId) ?? items[0];
  const targets = current?.targets.filter(({ cost }) => !ore || cost[ore] > 0);
  const goal = targets?.find(({ level }) => level === target) ?? targets?.[0];

  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (current && goal && !disabled) onSave(current.id, goal.level);
      }}
    >
      <div className="grid gap-2 sm:grid-cols-3">
        <PictureSelect
          label="Hero"
          container={container}
          value={hero}
          onChange={setHero}
          items={[
            { value: "", label: "All heroes" },
            ...[...new Set(options.map((item) => item.hero))].sort().map((value) => ({
              value,
              label: value,
              art: heroArt[value] ?? null,
            })),
          ]}
        />
        <PictureSelect
          label="Rarity"
          container={container}
          value={rarity}
          onChange={setRarity}
          items={[
            { value: "", label: "All rarities" },
            ...[...new Set(options.map((item) => item.rarity))]
              .sort((a, b) => rank(a) - rank(b))
              .map((value) => ({
                value,
                label: value,
                symbol: <Gem className={`size-4 ${rarityColor[value] ?? ""}`} />,
              })),
          ]}
        />
        <PictureSelect
          label="Ore used"
          container={container}
          value={ore}
          onChange={(value) => setOre(value as Ore | "")}
          items={[
            { value: "", label: "Any ore" },
            ...ores.map((value) => ({
              value,
              label: labels[value],
              art: {
                src: `https://assets.clashk.ing/resources/${value}_ore.webp`,
              },
            })),
          ]}
        />
      </div>
      {current && goal ? (
        <>
          <PictureSelect
            label="Equipment"
            container={container}
            value={String(current.id)}
            onChange={(value) => {
              setItemId(Number(value));
              setTarget(undefined);
            }}
            items={items.map((item) => ({
              value: String(item.id),
              label: item.name,
              detail: `${item.rarity} · ${item.hero} · Level ${item.current}`,
              art: art[item.id] ?? null,
            }))}
          />
          <PictureSelect
            label="Target level"
            container={container}
            value={String(goal.level)}
            onChange={(value) => setTarget(Number(value))}
            items={(targets ?? []).map(({ level }) => ({
              value: String(level),
              label: `Level ${level}`,
            }))}
          />
          <p className="text-sm font-medium">
            Level {current.current} → {goal.level} · {costLabel(goal.cost)}
          </p>
          <Button type="submit" size="touch" disabled={disabled}>
            {defaultTarget === undefined ? "Add to priorities" : "Save target"}
          </Button>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">No available upgrades match these filters.</p>
      )}
      {unsupported.length > 0 && (
        <p className="text-xs text-muted-foreground">
          Equipment data unavailable for {unsupported.length} imported{" "}
          {unsupported.length === 1 ? "item" : "items"}.
        </p>
      )}
    </form>
  );
}

function PriorityRow({
  id,
  name,
  target,
  index,
  disabled,
  children,
}: {
  id: number;
  name: string;
  target: number;
  index: number;
  disabled: boolean;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition } =
    useSortable({ id, disabled });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-card px-2 py-1"
    >
      <Button
        ref={setActivatorNodeRef}
        type="button"
        variant="ghost"
        size="touch-icon"
        disabled={disabled}
        aria-label={`Drag ${name}`}
        className="touch-none cursor-grab"
        {...attributes}
        {...listeners}
      >
        <GripVertical />
      </Button>
      <span className="min-w-36 flex-1 text-sm font-medium">
        {index + 1}. {name} · Target level {target}
      </span>
      <div className="flex flex-wrap gap-1">{children}</div>
    </li>
  );
}
