import { z } from "zod";

/** Shared rules for the sign-up, sign-in and reset-password forms. Checked on the server. */

export const PASSWORD_MIN = 8;
// bcrypt (used by Supabase Auth) ignores bytes past 72.
export const PASSWORD_MAX = 72;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254));

export const codeSchema = z
  .string()
  .transform((s) => s.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "Enter the 6 digits."));

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`)
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/\d/, "Include at least one number.");

/** A new password typed twice: both must match. */
export const newPasswordSchema = z
  .object({ password: passwordSchema, confirm: z.string() })
  .refine((v) => v.password === v.confirm, {
    message: "The two passwords don't match.",
    path: ["confirm"],
  });

/** First error message from a failed zod parse. */
export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again.";
}

/** Supabase Auth error codes worth a specific message; everything else gets the fallback. */
export function authErrorMessage(code: string | undefined, fallback: string): string {
  switch (code) {
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Too many emails were sent. Wait a few minutes and try again.";
    case "weak_password":
      return `Choose a stronger password: at least ${PASSWORD_MIN} characters with letters and numbers.`;
    case "same_password":
      return "Choose a password you haven't used for this account.";
    case "otp_expired":
      return "That code is wrong or expired. Check it, or send a new one.";
    default:
      return fallback;
  }
}

/** What every auth form step returns to the page. */
export type AuthState = {
  step: "form" | "code" | "password";
  /** Which email code is being entered: a sign-in code or the one-time sign-up confirmation. */
  kind?: "login" | "signup";
  email?: string;
  status: "idle" | "sent" | "error";
  message?: string;
};

export const initialAuthState: AuthState = { step: "form", status: "idle" };
