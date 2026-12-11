"use server";

import { redirect } from "next/navigation";
import {
  authErrorMessage,
  emailSchema,
  firstIssue,
  newPasswordSchema,
  type AuthState,
} from "@/lib/auth-schemas";
import {
  allowAuthAttempt,
  HUMAN_CHECK_FAILED,
  passesHumanCheck,
  RATE_LIMITED,
} from "@/lib/auth-guard";
import { createClient } from "@/lib/supabase/server";

/**
 * Create an account with email and password, then email a one-time code to confirm the
 * address. The account can't sign in until the code is entered.
 */
export async function signUp(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { step: "form", status: "error", message: firstIssue(email.error) };
  const passwords = newPasswordSchema.safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!passwords.success)
    return {
      step: "form",
      email: email.data,
      status: "error",
      message: firstIssue(passwords.error),
    };
  if (!(await passesHumanCheck(formData)))
    return { step: "form", email: email.data, status: "error", message: HUMAN_CHECK_FAILED };
  if (!(await allowAuthAttempt("email", email.data)))
    return { step: "form", email: email.data, status: "error", message: RATE_LIMITED };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: email.data,
    password: passwords.data.password,
  });
  if (error)
    return {
      step: "form",
      email: email.data,
      status: "error",
      message: authErrorMessage(error.code, "Couldn't create the account. Try again in a minute."),
    };
  // Only happens if email confirmation is switched off in Supabase.
  if (data.session) redirect("/dashboard");
  // An email that already has an account gets the same answer, so the form doesn't reveal it.
  return {
    step: "code",
    kind: "signup",
    email: email.data,
    status: "sent",
    message: `If ${email.data} is new here, we sent it a 6-digit code. Already have an account? Sign in, or use "Forgot password?" on the sign-in page.`,
  };
}
