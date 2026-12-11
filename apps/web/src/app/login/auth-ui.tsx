"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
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
