"use client";

import { Castle } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { UpgradeArt } from "./upgrade-art";

/** The visible part of a picture, as fractions of its width and height. */
type Box = { x: number; y: number; w: number; h: number };

// Measured once per picture and shared by every card that shows it.
const boxes = new Map<string, Box | null>();

/**
 * Finds the part of a picture that isn't transparent, so the card can frame the item itself
 * instead of the empty margins the game art ships with (some pictures are 60% margin). Both art
 * hosts allow cross-origin reads; if a browser still refuses, the picture is shown whole.
 */
function measure(img: HTMLImageElement): Box | null {
  const key = img.currentSrc || img.src;
  const cached = boxes.get(key);
  if (cached !== undefined) return cached;
  let box: Box | null = null;
  try {
    const side = 96;
    const scale = side / Math.max(img.naturalWidth, img.naturalHeight);
    const cw = Math.max(1, Math.round(img.naturalWidth * scale));
    const ch = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (ctx) {
      ctx.drawImage(img, 0, 0, cw, ch);
      const { data } = ctx.getImageData(0, 0, cw, ch);
      let x0 = cw;
      let y0 = ch;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < ch; y++) {
        for (let x = 0; x < cw; x++) {
          // Ignore faint shadows and glows at the edge.
          if (data[(y * cw + x) * 4 + 3]! > 24) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 >= x0 && y1 >= y0) {
        box = { x: x0 / cw, y: y0 / ch, w: (x1 - x0 + 1) / cw, h: (y1 - y0 + 1) / ch };
      }
    }
  } catch {
    box = null; // A tainted canvas: keep the whole picture.
  }
  boxes.set(key, box);
  return box;
}

/** Places the image so its visible part fills the frame, centred, without cropping it. */
function fitStyle(box: Box, img: { w: number; h: number }): CSSProperties {
  // Work in frame units: the visible part's longer side becomes the frame's side.
  const bw = box.w * img.w;
  const bh = box.h * img.h;
  const k = 1 / Math.max(bw, bh);
  const width = img.w * k;
  const height = img.h * k;
  const left = -box.x * width + (1 - bw * k) / 2;
  const top = -box.y * height + (1 - bh * k) / 2;
  const pct = (n: number) => `${(n * 100).toFixed(3)}%`;
  return {
    position: "absolute",
    left: pct(left),
    top: pct(top),
    width: pct(width),
    height: pct(height),
    maxWidth: "none",
  };
}

export function Illustration({
  art,
  variant = "ongoing",
}: {
  art: UpgradeArt | null;
  variant?: "station" | "comparison" | "ongoing" | "row";
}) {
  const [failed, setFailed] = useState(false);
  const [fit, setFit] = useState<CSSProperties | null>(null);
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

  const onReady = (img: HTMLImageElement) => {
    const box = measure(img);
    setFit(box ? fitStyle(box, { w: img.naturalWidth, h: img.naturalHeight }) : null);
    setLoaded(true);
  };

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
          // A plain <img>: it is measured on load, and the art hosts already serve sized files.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={art.src}
            alt=""
            width={160}
            height={160}
            crossOrigin="anonymous"
            referrerPolicy="no-referrer"
            decoding="async"
            // A cached image can finish before hydration, so onLoad never fires: check on mount.
            ref={(img) => {
              if (img?.complete && img.naturalWidth > 0 && !loaded) onReady(img);
            }}
            onLoad={(e) => onReady(e.currentTarget)}
            onError={() => setFailed(true)}
            style={fit ?? undefined}
            className={`block ${fit ? "" : "absolute inset-0 size-full object-contain object-center"} ${loaded ? "" : "opacity-0"}`}
          />
        )}
      </span>
    </span>
  );
}
