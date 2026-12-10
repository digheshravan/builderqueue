"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = {
  step: "email" | "code";
  email?: string;
  status: "idle" | "sent" | "error";
  message?: string;
};

const emailSchema = z.email().max(254);
const codeSchema = z.string().regex(/^\d{6}$/);

/** Step 1: email a 6-digit code. Creates the account on first sign-in. */
export async function sendCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = emailSchema.safeParse(
    String(formData.get("email") ?? "")
      .trim()
      .toLowerCase(),
  );
  if (!parsed.success)
    return { step: "email", status: "error", message: "Enter a valid email address." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email: parsed.data });
  if (error)
    return {
      step: "email",
      email: parsed.data,
      status: "error",
      message: "Couldn't send the code. Wait a minute and try again.",
    };
  return {
    step: "code",
    email: parsed.data,
    status: "sent",
    message: `We sent a 6-digit code to ${parsed.data}.`,
  };
}

/** Step 2: check the code. A correct code verifies the email and signs in. */
export async function verifyCode(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!email.success) return { step: "email", status: "error", message: "Start again." };
  const code = codeSchema.safeParse(String(formData.get("code") ?? "").replace(/\s/g, ""));
  if (!code.success)
    return { step: "code", email: email.data, status: "error", message: "Enter the 6 digits." };

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({
    email: email.data,
    token: code.data,
    type: "email",
  });
  if (error)
    return {
      step: "code",
      email: email.data,
      status: "error",
      message: "That code is wrong or expired. Check it, or send a new one.",
    };
  redirect("/dashboard");
}
