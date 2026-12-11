"use client";

import { useActionState, useState } from "react";
import { initialAuthState, type AuthState } from "@/lib/auth-schemas";
import { resendEmailCode, sendLoginCode, signInWithPassword, verifyEmailCode } from "./actions";
import {
  AuthMessage,
  CodeStep,
  EmailField,
  HumanCheck,
  PasswordField,
  SubmitButton,
  TextLink,
  useBackToForm,
} from "./auth-ui";

type Method = "password" | "code";

async function dispatch(prev: AuthState, formData: FormData) {
  switch (formData.get("intent")) {
    case "password":
      return signInWithPassword(prev, formData);
    case "verify":
      return verifyEmailCode(prev, formData);
    case "resend":
      return resendEmailCode(prev, formData);
    default:
      return sendLoginCode(prev, formData);
  }
}

const METHODS: { id: Method; label: string }[] = [
  { id: "password", label: "Password" },
  { id: "code", label: "Email code" },
];

export function LoginForm() {
  const [state, action, pending] = useActionState(dispatch, initialAuthState);
  const [method, setMethod] = useState<Method>("password");
  const { back, goBack } = useBackToForm(state);

  if (state.step === "code" && !back) {
    return (
      <CodeStep
        state={state}
        action={action}
        pending={pending}
        submitLabel={state.kind === "signup" ? "Confirm and sign in" : "Sign in"}
        onBack={goBack}
      />
    );
  }

  const shown = back ? { ...state, message: undefined } : state;
  return (
    <div className="flex flex-col gap-4">
      <div
        role="radiogroup"
        aria-label="Sign-in method"
        className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
      >
        {METHODS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={method === m.id}
            onClick={() => setMethod(m.id)}
            className="min-h-touch rounded-md text-sm font-medium text-muted-foreground aria-checked:bg-background aria-checked:text-foreground aria-checked:shadow-sm"
          >
            {m.label}
          </button>
        ))}
      </div>

      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value={method === "password" ? "password" : "send"} />
        <EmailField defaultValue={state.email} />
        {method === "password" ? (
          <>
            <PasswordField autoComplete="current-password" />
            <div className="-mt-1 text-right text-sm">
              <TextLink href="/login/reset">Forgot password?</TextLink>
            </div>
            <HumanCheck resetKey={state} />
            <SubmitButton pending={pending}>{pending ? "Signing in…" : "Sign in"}</SubmitButton>
          </>
        ) : (
          <>
            <HumanCheck resetKey={state} />
            <SubmitButton pending={pending}>
              {pending ? "Sending…" : "Email me a code"}
            </SubmitButton>
          </>
        )}
        <AuthMessage state={shown} />
      </form>
    </div>
  );
}
