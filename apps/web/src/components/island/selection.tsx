"use client";

import { createContext, useContext } from "react";

export const IslandSelection = createContext<{
  selected: string | null;
  select: (id: string) => void;
  isSelectable?: (id: string) => boolean;
} | null>(null);

export function SelectTimelineLane({ id, label }: { id: string; label: string }) {
  const selection = useContext(IslandSelection);
  if (!selection || selection.isSelectable?.(id) === false)
    return <h3 className="font-semibold">{label}</h3>;
  return (
    <h3 className="font-semibold">
      <button
        type="button"
        aria-pressed={selection.selected === id}
        onClick={() => selection.select(id)}
        className="inline-flex min-h-touch items-center rounded-md text-left aria-pressed:text-primary"
      >
        {label}
      </button>
    </h3>
  );
}
