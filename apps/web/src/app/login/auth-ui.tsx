"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass, labelClass } from "@/components/ui/form-styles";
import type { AuthState } from "@/lib/auth-schemas";

/** Shared pieces of the sign-in, sign-up and reset-password forms. */

export function AuthMessage({ state }: { state: AuthState }) {
  if (!state.message) return null;
  const error = state.status === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      className={error ? "text-sm text-destructive" : "text-sm text-green-700 dark:text-green-400"}
    >
      {state.message}
    </p>
  );
}

export function EmailField({ defaultValue }: { defaultValue?: string }) {
  return (
    <label className={labelClass}>
      Email
      <input
        name="email"
        type="email"
        required
        autoComplete="email"
        defaultValue={defaultValue}
        className={fieldClass}
      />
    </label>
  );
}

export function PasswordField({
  name = "password",
  label = "Password",
  autoComplete,
  hint,
}: {
  name?: string;
  label?: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
}) {
  const [shown, setShown] = useState(false);
  const id = useId();
  return (
    <div className={labelClass}>
      <label htmlFor={`${id}-input`}>{label}</label>
      <div className="relative">
        <input
          id={`${id}-input`}
          name={name}
          type={shown ? "text" : "password"}
          required
          autoComplete={autoComplete}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={`${fieldClass} w-full pr-12`}
        />
        <button
          type="button"
          onClick={() => setShown((s) => !s)}
          aria-label={shown ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          aria-pressed={shown}
          className="absolute inset-y-0 right-0 flex w-touch items-center justify-center text-muted-foreground hover:text-foreground"
        >
          {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-xs font-normal text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id: string) => void;
  remove: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileScript: Promise<void> | null = null;
function loadTurnstile(): Promise<void> {
  turnstileScript ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      turnstileScript = null;
      reject(new Error("turnstile_load_failed"));
    };
    document.head.appendChild(script);
  });
  return turnstileScript;
}

/**
 * Cloudflare Turnstile check for forms that sign in or send an email. It adds a hidden
 * cf-turnstile-response field to the form and stays invisible unless Cloudflare needs the visitor
 * to tick a box. Renders nothing when NEXT_PUBLIC_TURNSTILE_SITE_KEY isn't set. Each token works
 * once, so pass the latest form state as resetKey to get a fresh token after every answer.
 */
export function HumanCheck({ resetKey }: { resetKey: unknown }) {
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);

  useEffect(() => {
    if (!siteKey) return;
    let cancelled = false;
    loadTurnstile()
      .then(() => {
        if (cancelled || !box.current || !window.turnstile) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          appearance: "interaction-only",
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (widget.current) window.turnstile?.reset(widget.current);
  }, [resetKey]);

  if (!siteKey) return null;
  return <div ref={box} />;
}

export function SubmitButton({ pending, children }: { pending: boolean; children: ReactNode }) {
  return (
    <Button type="submit" size="touch" disabled={pending} className="w-full text-base">
      {children}
    </Button>
  );
}

/**
 * Step 2 of any flow: type the 6-digit code from the email. Posts intent "verify" with the
 * email and kind; "Send a new code" posts intent "resend".
 */
export function CodeStep({
  state,
  action,
  pending,
  submitLabel,
  onBack,
}: {
  state: AuthState;
  action: (formData: FormData) => void;
  pending: boolean;
  submitLabel: string;
  onBack: () => void;
}) {
  const hidden = (
    <>
      <input type="hidden" name="email" value={state.email ?? ""} />
      <input type="hidden" name="kind" value={state.kind ?? "login"} />
    </>
  );
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="verify" />
        {hidden}
        <label className={labelClass}>
          6-digit code
          <input
            name="code"
            required
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            placeholder="123456"
            className={`${fieldClass} font-mono text-lg tracking-[0.4em]`}
          />
        </label>
        <SubmitButton pending={pending}>{pending ? "Checking…" : submitLabel}</SubmitButton>
        <AuthMessage state={state} />
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <form action={action}>
          <input type="hidden" name="intent" value="resend" />
          {hidden}
          <HumanCheck resetKey={state} />
          <button type="submit" disabled={pending} className="min-h-touch hover:underline">
            Send a new code
          </button>
        </form>
        <button type="button" onClick={onBack} className="min-h-touch hover:underline">
          Use a different email
        </button>
      </div>
    </div>
  );
}

/**
 * Lets "Use a different email" return to the first step until the server sends a new state.
 * Returns whether the user is back on the first step, and the function to go back.
 */
export function useBackToForm(state: AuthState) {
  const [leftState, setLeftState] = useState<AuthState | null>(null);
  return { back: leftState === state, goBack: () => setLeftState(state) };
}

export function AuthLinks({ children }: { children: ReactNode }) {
  return <p className="text-center text-sm text-muted-foreground">{children}</p>;
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-medium text-foreground underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}
