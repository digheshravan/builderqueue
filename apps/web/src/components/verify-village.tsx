"use client";

import { cocVerificationToken } from "@builderqueue/core/coc-profile";
import { BadgeCheck, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { useOnline } from "@/lib/use-online";
import { Button } from "./ui/button";
import { fieldClass, labelClass } from "./ui/form-styles";

const verificationErrors: Partial<Record<number, string>> = {
  400: "Enter the API token shown in Clash of Clans.",
  401: "Sign in again to verify this village.",
  404: "This village is unavailable.",
  422: "That token didn’t match this village. Copy a fresh token from the game.",
  429: "Too many attempts. Wait a minute and try again.",
};
const unavailable = "Clash API unavailable. Try again in a moment.";

export function VerifyVillage({ tag, verified = false }: { tag: string; verified?: boolean }) {
  const router = useRouter();
  const online = useOnline();
  const tokenField = useRef<HTMLInputElement>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!online || pending) return;
    const token = cocVerificationToken.safeParse(tokenField.current?.value.trim());
    event.currentTarget.reset();
    if (!token.success) {
      setError(verificationErrors[400]!);
      return;
    }

    setPending(true);
    setError(null);
    try {
      const response = await fetch(`/api/coc/players/${encodeURIComponent(tag)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token: token.data }),
        signal: AbortSignal.timeout(12_000),
      });
      if (response.ok && (await response.json()).verified === true) {
        setConfirmed(true);
        router.refresh();
      } else {
        setError(verificationErrors[response.status] ?? unavailable);
      }
    } catch {
      setError(unavailable);
    } finally {
      setPending(false);
    }
  }

  if (verified || confirmed) {
    return (
      <p
        role={confirmed ? "status" : undefined}
        className="inline-flex items-center gap-2 text-sm font-medium text-primary"
      >
        <BadgeCheck aria-hidden className="size-4" /> Verified village
      </p>
    );
  }

  return (
    <details className="rounded-xl border border-border bg-background px-3">
      <summary className="min-h-touch cursor-pointer rounded-md py-3 text-sm font-medium">
        Verify with in-game API token
      </summary>
      <form method="post" onSubmit={submit} className="space-y-3 pb-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          In Clash of Clans, go to Settings → More Settings → API Token. Copy the token for {tag}.
        </p>
        <label className={labelClass}>
          In-game API token
          <input
            ref={tokenField}
            required
            type="password"
            maxLength={128}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            className={fieldClass}
          />
        </label>
        <Button variant="outline" size="touch" type="submit" disabled={pending || !online}>
          <ShieldCheck aria-hidden /> {pending ? "Verifying…" : "Verify village"}
        </Button>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    </details>
  );
}
