"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import {
  authErrorMessage,
  codeSchema,
  emailSchema,
  firstIssue,
  type AuthState,
} from "@/lib/auth-schemas";
import {
  allowAuthAttempt,
  HUMAN_CHECK_FAILED,
  passesHumanCheck,
  RATE_LIMITED,
} from "@/lib/auth-guard";
import { createClient } from "@/lib/supabase/server";

const kindSchema = z.enum(["login", "signup"]);
const SENT = "If an account uses this email, we sent it a 6-digit code.";

function codeStep(email: string, kind: "login" | "signup", message: string): AuthState {
  return { step: "code", kind, email, status: "sent", message };
}

/** Sends the one-time confirmation code again for an account that hasn't confirmed its email. */
async function resendSignupCode(email: string): Promise<AuthState> {
  if (!(await allowAuthAttempt("email", email)))
    return { step: "code", kind: "signup", email, status: "error", message: RATE_LIMITED };
  const supabase = await createClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });
  if (error)
    return {
      step: "code",
      kind: "signup",
      email,
      status: "error",
      message: authErrorMessage(error.code, "Couldn't send the code. Try again in a minute."),
    };
  return codeStep(email, "signup", `Confirm your email first: we sent a 6-digit code to ${email}.`);
}

/** Sign in with email and password. */
export async function signInWithPassword(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { step: "form", status: "error", message: firstIssue(email.error) };
  const password = String(formData.get("password") ?? "");
  if (!password)
    return { step: "form", email: email.data, status: "error", message: "Enter your password." };
  if (!(await passesHumanCheck(formData)))
    return { step: "form", email: email.data, status: "error", message: HUMAN_CHECK_FAILED };
  if (!(await allowAuthAttempt("password", email.data)))
    return { step: "form", email: email.data, status: "error", message: RATE_LIMITED };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: email.data, password });
  if (error?.code === "email_not_confirmed") return resendSignupCode(email.data);
  if (error)
    return {
      step: "form",
      email: email.data,
      status: "error",
      message: authErrorMessage(error.code, "Wrong email or password."),
    };
  redirect("/dashboard");
}

/** Email a sign-in code to an existing account. Never creates an account. */
export async function sendLoginCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { step: "form", status: "error", message: firstIssue(email.error) };
  if (!(await passesHumanCheck(formData)))
    return { step: "form", email: email.data, status: "error", message: HUMAN_CHECK_FAILED };
  if (!(await allowAuthAttempt("email", email.data)))
    return { step: "form", email: email.data, status: "error", message: RATE_LIMITED };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: false },
  });
  // An unknown email fails here; answer the same way so the form doesn't reveal who has an account.
  if (error && !["otp_disabled", "signup_disabled", "user_not_found"].includes(error.code ?? ""))
    return {
      step: "form",
      email: email.data,
      status: "error",
      message: authErrorMessage(error.code, "Couldn't send the code. Try again in a minute."),
    };
  return codeStep(email.data, "login", SENT);
}

/** Check a 6-digit code: a sign-in code, or the one-time sign-up confirmation. Signs in on success. */
export async function verifyEmailCode(_prev: AuthState, formData: FormData): Promise<AuthState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  const kind = kindSchema.safeParse(formData.get("kind"));
  if (!email.success || !kind.success)
    return { step: "form", status: "error", message: "Start again." };
  const code = codeSchema.safeParse(String(formData.get("code") ?? ""));
  if (!code.success)
    return {
      step: "code",
      kind: kind.data,
      email: email.data,
      status: "error",
      message: firstIssue(code.error),
    };
  if (!(await allowAuthAttempt("verify", email.data)))
    return {
      step: "code",
      kind: kind.data,
      email: email.data,
      status: "error",
      message: RATE_LIMITED,
    };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email: email.data,
    token: code.data,
    type: kind.data === "signup" ? "signup" : "email",
  });
  if (error)
    return {
      step: "code",
      kind: kind.data,
      email: email.data,
      status: "error",
      message: authErrorMessage(
        error.code,
        "That code is wrong or expired. Check it, or send a new one.",
      ),
    };
  redirect("/dashboard");
}

/** "Send a new code" on the code step. */
export async function resendEmailCode(prev: AuthState, formData: FormData): Promise<AuthState> {
  const kind = kindSchema.safeParse(formData.get("kind"));
  if (kind.success && kind.data === "signup") {
    const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
    if (!email.success) return { step: "form", status: "error", message: "Start again." };
    if (!(await passesHumanCheck(formData)))
      return {
        step: "code",
        kind: "signup",
        email: email.data,
        status: "error",
        message: HUMAN_CHECK_FAILED,
      };
    return resendSignupCode(email.data);
  }
  return sendLoginCode(prev, formData);
}
