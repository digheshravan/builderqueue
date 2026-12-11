"use server";

import { redirect } from "next/navigation";
import {
  authErrorMessage,
  codeSchema,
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

/** Step 1: email a reset code. The answer is the same whether or not the account exists. */
export async function sendResetCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { step: "form", status: "error", message: firstIssue(email.error) };
  // "Send a new code" on the code step comes here too; keep the user on that step if refused.
  const step = formData.get("intent") === "resend" ? "code" : "form";
  if (!(await passesHumanCheck(formData)))
    return { step, email: email.data, status: "error", message: HUMAN_CHECK_FAILED };
  if (!(await allowAuthAttempt("email", email.data)))
    return { step, email: email.data, status: "error", message: RATE_LIMITED };

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email.data);
  if (error)
    return {
      step: "form",
      email: email.data,
      status: "error",
      message: authErrorMessage(error.code, "Couldn't send the code. Try again in a minute."),
    };
  return {
    step: "code",
    email: email.data,
    status: "sent",
    message: "If an account uses this email, we sent it a 6-digit reset code.",
  };
}

/** Step 2: check the reset code. A correct code opens a short session for choosing a password. */
export async function verifyResetCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { step: "form", status: "error", message: "Start again." };
  const code = codeSchema.safeParse(String(formData.get("code") ?? ""));
  if (!code.success)
    return { step: "code", email: email.data, status: "error", message: firstIssue(code.error) };
  if (!(await allowAuthAttempt("verify", email.data)))
    return { step: "code", email: email.data, status: "error", message: RATE_LIMITED };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email: email.data,
    token: code.data,
    type: "recovery",
  });
  if (error)
    return {
      step: "code",
      email: email.data,
      status: "error",
      message: authErrorMessage(
        error.code,
        "That code is wrong or expired. Check it, or send a new one.",
      ),
    };
  return { step: "password", email: email.data, status: "idle" };
}

/** Step 3: save the new password (typed twice), then sign out so the user signs in with it. */
export async function saveNewPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub)
    return { step: "form", status: "error", message: "The reset code expired. Start again." };

  const passwords = newPasswordSchema.safeParse({
    password: String(formData.get("password") ?? ""),
    confirm: String(formData.get("confirm") ?? ""),
  });
  if (!passwords.success)
    return { step: "password", status: "error", message: firstIssue(passwords.error) };

  const { error } = await supabase.auth.updateUser({ password: passwords.data.password });
  if (error)
    return {
      step: "password",
      status: "error",
      message: authErrorMessage(error.code, "Couldn't save the password. Try again."),
    };
  await supabase.auth.signOut();
  redirect("/login?notice=password-saved");
}
