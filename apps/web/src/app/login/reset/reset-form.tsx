"use client";

import { useActionState } from "react";
import { initialAuthState, PASSWORD_MIN, type AuthState } from "@/lib/auth-schemas";
import {
  AuthMessage,
  CodeStep,
  EmailField,
  HumanCheck,
  PasswordField,
  SubmitButton,
  useBackToForm,
} from "../auth-ui";
import { saveNewPassword, sendResetCode, verifyResetCode } from "./actions";

async function dispatch(prev: AuthState, formData: FormData) {
  switch (formData.get("intent")) {
    case "verify":
      return verifyResetCode(prev, formData);
    case "save":
      return saveNewPassword(prev, formData);
    default:
      // "send" and "resend" both email a new reset code.
      return sendResetCode(prev, formData);
  }
}

export function ResetForm() {
  const [state, action, pending] = useActionState(dispatch, initialAuthState);
  const { back, goBack } = useBackToForm(state);

  if (state.step === "password") {
    return (
      <form action={action} className="flex flex-col gap-3">
        <input type="hidden" name="intent" value="save" />
        <h2 className="text-lg font-medium">Choose a new password</h2>
        <PasswordField
          label="New password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters, with letters and numbers.`}
        />
        <PasswordField name="confirm" label="Re-enter new password" autoComplete="new-password" />
        <SubmitButton pending={pending}>{pending ? "Saving…" : "Save password"}</SubmitButton>
        <AuthMessage state={state} />
      </form>
    );
  }

  if (state.step === "code" && !back) {
    return (
      <CodeStep
        state={state}
        action={action}
        pending={pending}
        submitLabel="Continue"
        onBack={goBack}
      />
    );
  }

  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="intent" value="send" />
      <EmailField defaultValue={state.email} />
      <HumanCheck resetKey={state} />
      <SubmitButton pending={pending}>
        {pending ? "Sending…" : "Email me a reset code"}
      </SubmitButton>
      {!back && <AuthMessage state={state} />}
    </form>
  );
}
