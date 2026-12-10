"use client";

import type { Resource } from "@builderqueue/core";
import {
  ArrowDown,
  ArrowUp,
  Bomb,
  Castle,
  Coins,
  FlaskConical,
  PawPrint,
  Shield,
  Swords,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { PictureSelect } from "@/components/ui/picture-select";
import { RESOURCE_LABEL } from "@/lib/labels";

export interface PickerRow {
  id: string;
  name: string;
  resource: Resource;
  category: string;
  cost: number;
  durationSec: number;
  content: ReactNode;
}

const sorts = {
  short: (a: PickerRow, b: PickerRow) => a.durationSec - b.durationSec,
  long: (a: PickerRow, b: PickerRow) => b.durationSec - a.durationSec,
  cheap: (a: PickerRow, b: PickerRow) => a.cost - b.cost,
  expensive: (a: PickerRow, b: PickerRow) => b.cost - a.cost,
};

const resourceIcons = new Set<Resource>([
  "gold",
  "elixir",
  "dark_elixir",
  "builder_gold",
  "builder_elixir",
  "gems",
]);
const categoryIcons = {
  Defenses: Shield,
  Resources: Coins,
  Army: Swords,
  Troops: Swords,
  Spells: FlaskConical,
  Pets: PawPrint,
  Traps: Bomb,
};

export function OptionFilters({ rows }: { rows: PickerRow[] }) {
  const [resource, setResource] = useState("all");
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<keyof typeof sorts>("short");
  const resources = [...new Set(rows.map((row) => row.resource))].sort();
  const categories = [...new Set(rows.map((row) => row.category))].sort();
  const shown = rows
    .filter(
      (row) =>
        (resource === "all" || resource === row.resource) &&
        (category === "all" || category === row.category),
    )
    .sort((a, b) => sorts[sort](a, b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <PictureSelect
          label="Resource"
          value={resource}
          onChange={setResource}
          items={[
            { value: "all", label: "All resources" },
            ...resources.map((value) => ({
              value,
              label: RESOURCE_LABEL[value].replace(/^./, (initial) => initial.toUpperCase()),
              art: resourceIcons.has(value)
                ? { src: `https://assets.clashk.ing/resources/${value}.webp` }
                : undefined,
            })),
          ]}
        />
        <PictureSelect
          label="Building type"
          value={category}
          onChange={setCategory}
          items={[
            { value: "all", label: "All types" },
            ...categories.map((value) => {
              const Icon = categoryIcons[value as keyof typeof categoryIcons] ?? Castle;
              return {
                value,
                label: value,
                symbol: <Icon className="size-4 text-muted-foreground" />,
              };
            }),
          ]}
        />
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <PictureSelect
            label="Sort by"
            value={sort}
            onChange={(value) => setSort(value as keyof typeof sorts)}
            items={[
              {
                value: "short",
                label: "Duration",
                detail: "Shortest first",
                symbol: <ArrowUp className="size-4" />,
              },
              {
                value: "long",
                label: "Duration",
                detail: "Longest first",
                symbol: <ArrowDown className="size-4" />,
              },
              {
                value: "cheap",
                label: "Cost",
                detail: "Low to high",
                symbol: <ArrowUp className="size-4" />,
              },
              {
                value: "expensive",
                label: "Cost",
                detail: "High to low",
                symbol: <ArrowDown className="size-4" />,
              },
            ]}
          />
        </div>
      </div>
      {shown.length === 0 ? (
        <p role="status" className="text-sm text-muted-foreground">
          No upgrades match these filters.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {shown.map((row) => (
            <li key={row.id} className="space-y-2 rounded-lg border border-border bg-card p-3">
              {row.content}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
