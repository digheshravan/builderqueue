"use client";

import { useContext } from "react";
import { IslandSelection } from "@/components/island/selection";

const controlClass =
  "inline-flex min-h-touch items-center underline decoration-border underline-offset-4 hover:decoration-current";

export function HelperStationLink({ id, label }: { id: string; label: string }) {
  const selection = useContext(IslandSelection);

  if (!selection || !selection.isSelectable?.(id)) {
    return (
      <a href={`#lane-${id}`} className={controlClass}>
        {label}
      </a>
    );
  }

  return (
    <button
      type="button"
      className={controlClass}
      onClick={() => {
        selection.select(id);
        const station = document.getElementById(`station-${id}`);
        station?.focus({ preventScroll: true });
        station?.scrollIntoView({ block: "start", inline: "nearest" });
      }}
    >
      {label}
    </button>
  );
}
