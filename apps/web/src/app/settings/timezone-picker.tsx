"use client";

import { Combobox } from "@base-ui/react/combobox";
import { Check, ChevronDown, Globe2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { dropdownItem, dropdownList, dropdownPopup } from "@/components/ui/dropdown-styles";

export function TimezonePicker({ zones, initial }: { zones: string[]; initial: string }) {
  const id = useId();
  const field = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(initial);
  const items = zones.includes(initial) ? zones : [initial, ...zones];

  return (
    <div className="min-w-0 space-y-1">
      <label htmlFor={id} className="text-sm font-medium">
        Timezone
      </label>
      <input type="hidden" name="timezone" value={value} />
      <Combobox.Root
        items={items}
        value={items.includes(value) ? value : null}
        inputValue={value}
        onInputValueChange={setValue}
        onValueChange={(next) => {
          if (next !== null) setValue(next);
        }}
        openOnInputClick
      >
        <div
          ref={field}
          className="flex min-h-touch items-center gap-2 rounded-lg border border-input bg-background pl-3 text-foreground focus-within:outline-2 focus-within:outline-ring"
        >
          <Globe2 aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          <Combobox.Input
            id={id}
            required
            placeholder="Search timezones"
            className="min-h-touch min-w-0 flex-1 bg-transparent py-1 outline-none"
          />
          <Combobox.Trigger
            aria-label="Browse timezones"
            className="grid size-touch shrink-0 place-items-center focus-visible:outline-2 focus-visible:outline-ring"
          >
            <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
          </Combobox.Trigger>
        </div>
        <Combobox.Portal>
          <Combobox.Positioner
            anchor={field}
            align="start"
            sideOffset={5}
            positionMethod="fixed"
            className="z-50 w-[var(--anchor-width)] max-w-[var(--available-width)]"
          >
            <Combobox.Popup className={dropdownPopup}>
              <Combobox.Empty className="p-2 text-sm text-muted-foreground">
                No matching timezones
              </Combobox.Empty>
              <Combobox.List className={dropdownList}>
                {(zone: string) => (
                  <Combobox.Item key={zone} value={zone} className={dropdownItem}>
                    <span className="min-w-0 break-words">{zone}</span>
                    <Combobox.ItemIndicator className="text-primary">
                      <Check aria-hidden className="size-4" />
                    </Combobox.ItemIndicator>
                  </Combobox.Item>
                )}
              </Combobox.List>
            </Combobox.Popup>
          </Combobox.Positioner>
        </Combobox.Portal>
      </Combobox.Root>
    </div>
  );
}
