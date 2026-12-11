"use client";

import { useActionState } from "react";
import { initialAuthState, PASSWORD_MIN, type AuthState } from "@/lib/auth-schemas";
import { resendEmailCode, verifyEmailCode } from "../actions";
import {
  AuthMessage,
  CodeStep,
  EmailField,
  HumanCheck,
  PasswordField,
  SubmitButton,
  useBackToForm,
} from "../auth-ui";
import { signUp } from "./actions";

async function dispatch(prev: AuthState, formData: FormData) {
  switch (formData.get("intent")) {
    case "verify":
      return verifyEmailCode(prev, formData);
    case "resend":
      return resendEmailCode(prev, formData);
    default:
      return signUp(prev, formData);
  }
}

export function SignupForm() {
  const [state, action, pending] = useActionState(dispatch, initialAuthState);
  const { back, goBack } = useBackToForm(state);

  if (state.step === "code" && !back) {
    return (
      <CodeStep
        state={state}
        action={action}
        pending={pending}
        submitLabel="Confirm email"
        onBack={goBack}
      />
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="intent" value="signup" />
      <EmailField defaultValue={state.email} />
      <PasswordField
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters, with letters and numbers.`}
      />
      <PasswordField name="confirm" label="Confirm password" autoComplete="new-password" />
      <HumanCheck resetKey={state} />
      <SubmitButton pending={pending}>{pending ? "Creating…" : "Create account"}</SubmitButton>
      {!back && <AuthMessage state={state} />}
    </form>
  );
}
