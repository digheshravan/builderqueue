"use client";

import { Castle } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

export function HallImage({ src, label }: { src: string | null; label: string }) {
  const [failed, setFailed] = useState(false);

  return (
    <div className="grid aspect-square w-full max-w-40 place-items-center rounded-xl bg-accent/55">
      {src && !failed ? (
        <Image
          src={src}
          alt={label}
          width={240}
          height={240}
          unoptimized
          loading="eager"
          fetchPriority="high"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="aspect-square w-full object-contain"
        />
      ) : (
        <Castle aria-hidden className="size-12 text-muted-foreground" />
      )}
    </div>
  );
}
