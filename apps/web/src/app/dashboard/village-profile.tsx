"use client";

import { cocProfileResult, type CocProfileResult } from "@builderqueue/core/coc-profile";
import { formatLocal } from "@builderqueue/core/format";
import { BadgeCheck, Castle } from "lucide-react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adoptedNickname } from "@/lib/coc-nickname";
import type { Village } from "./village-availability";

function ProfileIcon({ src, size }: { src?: string; size: number }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <Castle aria-hidden width={size} height={size} />;
  return (
    <Image
      width={size}
      height={size}
      src={src}
      alt=""
      unoptimized
      className="shrink-0 object-contain"
      style={{ width: size, height: size }}
      onError={() => setFailed(true)}
    />
  );
}

export function VillageProfile({ village, timezone }: { village: Village; timezone: string }) {
  const [result, setResult] = useState<CocProfileResult>();
  const { tag, nickname } = village;
  const router = useRouter();
  // The profile route just saved the in-game name; reload so the headers show it.
  const named = adoptedNickname(nickname, tag, result) !== null;
  useEffect(() => {
    if (named) router.refresh();
  }, [named, router]);
  useEffect(() => {
    let controller: AbortController | undefined;

    async function load() {
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const response = await fetch(`/api/coc/players/${encodeURIComponent(tag)}`, {
          signal: request.signal,
        });
        const parsed = cocProfileResult.safeParse(await response.json());
        if (parsed.success && (!parsed.data.profile || parsed.data.profile.tag === tag)) {
          if (!request.signal.aborted) setResult(parsed.data);
          return;
        }
      } catch {
        // Keep the imported village available when the profile route cannot be reached.
      }
      if (!request.signal.aborted) {
        setResult({
          status: "unavailable",
          profile: null,
          verified: village.verified,
          fetchedAt: null,
        });
      }
    }

    void load();
    window.addEventListener("online", load);
    return () => {
      controller?.abort();
      window.removeEventListener("online", load);
    };
  }, [tag, village.verified]);

  const profile = result?.profile;
  const townHall = profile?.townHallLevel ?? village.townHall;
  const badge = profile?.clan?.badgeUrls;
  const badgeSrc = badge?.small ?? badge?.medium ?? badge?.large;
  const icons = profile?.league?.iconUrls;
  const leagueSrc = icons?.tiny ?? icons?.small ?? icons?.medium;
  const verified = result?.verified ?? village.verified;

  return (
    <header className="space-y-2">
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl border border-border bg-muted text-muted-foreground">
          <ProfileIcon key={badgeSrc} src={badgeSrc} size={badgeSrc ? 35 : 22} />
        </span>
        <div className="min-w-0">
          <h2
            id={`village-${village.id}`}
            className="text-xl font-medium tracking-tight [overflow-wrap:anywhere]"
          >
            {nickname}
          </h2>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            {tag !== nickname && <span className="font-mono text-xs">{tag}</span>}
            {townHall !== null && <span>Town Hall {townHall}</span>}
            {verified && (
              <span className="inline-flex items-center gap-1 font-medium">
                <BadgeCheck className="size-4" aria-hidden /> Verified
              </span>
            )}
          </p>
        </div>
      </div>
      <div className="min-h-11 space-y-1">
        {profile && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground [overflow-wrap:anywhere]">
            {profile.name !== nickname && <span>{profile.name}</span>}
            {profile.clan && (
              <span className="font-medium text-foreground">{profile.clan.name}</span>
            )}
            {profile.league && (
              <span className="inline-flex min-w-0 items-center gap-1.5">
                {leagueSrc && <ProfileIcon key={leagueSrc} src={leagueSrc} size={19} />}
                <span>{profile.league.name}</span>
              </span>
            )}
          </div>
        )}
        {!result && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden className="h-2 w-8 motion-safe:animate-pulse rounded-full bg-muted" />
            Loading Clash profile
          </p>
        )}
        {result?.status === "unavailable" && (
          <p className="text-sm text-muted-foreground">
            Clash API unavailable
            {profile &&
              result.fetchedAt &&
              ` · Profile from ${formatLocal(Date.parse(result.fetchedAt) / 1000, timezone)}`}
          </p>
        )}
      </div>
    </header>
  );
}
