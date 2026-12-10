"use client";

import { Castle } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { UpgradeArt } from "./upgrade-art";

export function Illustration({
  art,
  variant = "ongoing",
}: {
  art: UpgradeArt | null;
  variant?: "station" | "comparison" | "ongoing" | "row";
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const sizes = {
    ongoing: "size-20 sm:size-24 lg:size-40",
    comparison: "size-14 sm:size-16",
    station: "size-14 sm:size-16",
    row: "size-11 sm:size-12",
  };
  const contentSize =
    variant === "station"
      ? "inset-[6%] motion-safe:transition-transform motion-safe:group-aria-pressed:scale-110"
      : "inset-1";
  return (
    <span
      data-station-art-frame
      className={`relative block shrink-0 overflow-hidden ${sizes[variant]}`}
    >
      <span className={`absolute grid place-items-center ${contentSize}`}>
        {(!loaded || failed || !art) && (
          <Castle aria-hidden className="size-7 text-muted-foreground/70" />
        )}
        {art && !failed && (
          <Image
            src={art.src}
            alt=""
            width={160}
            height={160}
            unoptimized
            referrerPolicy="no-referrer"
            style={art.inset ? { objectViewBox: `inset(${art.inset})` } : undefined}
            // A cached image can finish before hydration, so onLoad never fires: check on mount.
            ref={(img) => {
              if (img?.complete && img.naturalWidth > 0) setLoaded(true);
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setFailed(true)}
            className={`absolute inset-0 block size-full object-contain object-center ${loaded ? "" : "opacity-0"}`}
          />
        )}
      </span>
    </span>
  );
}
