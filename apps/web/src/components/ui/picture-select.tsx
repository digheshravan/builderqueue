"use client";

import { Select } from "@base-ui/react/select";
import { Check, ChevronDown, ImageOff } from "lucide-react";
import Image from "next/image";
import { createContext, useContext, useId, useState, type ReactNode, type RefObject } from "react";
import { dropdownItem, dropdownList, dropdownPopup } from "./dropdown-styles";

export const DropdownContainer = createContext<RefObject<HTMLElement | null> | undefined>(
  undefined,
);

type OptionArt = { src: string; inset?: string };

export type PictureOption = {
  value: string;
  label: string;
  detail?: string;
  art?: OptionArt | null;
  symbol?: ReactNode;
};

export function PictureSelect({
  label,
  items,
  value,
  onChange,
  container,
}: {
  label: string;
  items: readonly PictureOption[];
  value: string;
  onChange: (value: string) => void;
  container?: RefObject<HTMLElement | null>;
}) {
  const labelId = useId();
  const parentContainer = useContext(DropdownContainer);
  const selected = items.find((item) => item.value === value);
  return (
    <div className="min-w-0 space-y-1">
      <span id={labelId} className="text-sm font-medium">
        {label}
      </span>
      <Select.Root<string>
        value={value}
        items={items}
        modal={false}
        onValueChange={(next) => {
          if (next !== null) onChange(next);
        }}
      >
        <Select.Trigger
          aria-labelledby={labelId}
          className="flex min-h-touch w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-2.5 py-1.5 text-left text-sm focus-visible:outline-2 focus-visible:outline-ring data-popup-open:border-ring"
        >
          <Select.Value className="min-w-0">
            {selected ? <PictureLabel item={selected} /> : "Select an option"}
          </Select.Value>
          <Select.Icon>
            <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={container ?? parentContainer}>
          <Select.Positioner
            align="start"
            sideOffset={5}
            alignItemWithTrigger={false}
            positionMethod="fixed"
            className="z-50 w-[var(--anchor-width)] min-w-[min(11rem,var(--available-width))] max-w-[var(--available-width)]"
          >
            <Select.Popup className={dropdownPopup}>
              <Select.List className={dropdownList}>
                {items.map((item) => (
                  <Select.Item
                    key={item.value}
                    value={item.value}
                    label={item.label}
                    className={dropdownItem}
                  >
                    <Select.ItemText className="min-w-0">
                      <PictureLabel item={item} />
                    </Select.ItemText>
                    <Select.ItemIndicator className="shrink-0 text-primary">
                      <Check aria-hidden className="size-4" />
                    </Select.ItemIndicator>
                  </Select.Item>
                ))}
              </Select.List>
            </Select.Popup>
          </Select.Positioner>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}

function PictureLabel({ item }: { item: PictureOption }) {
  return (
    <span className="flex min-w-0 items-center gap-2 text-sm">
      {item.art !== undefined ? (
        <ChoiceArt key={item.art?.src} art={item.art} />
      ) : (
        item.symbol && (
          <span aria-hidden className="grid size-7 shrink-0 place-items-center">
            {item.symbol}
          </span>
        )
      )}
      <span className="min-w-0 break-words">
        <span className="block">{item.label}</span>
        {item.detail && (
          <span className="block text-xs font-normal text-muted-foreground">{item.detail}</span>
        )}
      </span>
    </span>
  );
}

function ChoiceArt({ art }: { art: OptionArt | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className="relative grid size-9 shrink-0 place-items-center overflow-hidden">
      {art && !failed ? (
        <Image
          src={art.src}
          alt=""
          width={40}
          height={40}
          loading="eager"
          unoptimized
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          style={art.inset ? { objectViewBox: `inset(${art.inset})` } : undefined}
          className="absolute inset-0 size-full object-contain"
        />
      ) : (
        <ImageOff aria-hidden className="size-4 text-muted-foreground" />
      )}
    </span>
  );
}
