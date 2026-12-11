import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "./supabase/admin";

/**
 * Security review H2. Supabase sees every auth call coming from this server, so its own per-IP
 * limits cover all visitors together. These checks limit each visitor IP and each email address
 * here, before Supabase is called, and check the Cloudflare Turnstile token when keys are set.
 */

export type AuthAction = "password" | "email" | "verify";

/** [max attempts, window in seconds] per visitor IP and per email address. */
const LIMITS: Record<AuthAction, { ip: [number, number]; email: [number, number] }> = {
  // Password sign-in.
  password: { ip: [20, 600], email: [10, 600] },
  // Anything that sends an email: sign-up, sign-in code, new code, reset code.
  email: { ip: [10, 3600], email: [5, 3600] },
  // Checking a 6-digit code.
  verify: { ip: [30, 900], email: [10, 900] },
};

export const RATE_LIMITED = "Too many attempts. Wait a few minutes and try again.";
export const HUMAN_CHECK_FAILED = "Couldn't confirm you're a person. Try again.";

/** The visitor's IP. On Vercel the first x-forwarded-for entry is set by Vercel itself. */
async function visitorIp(): Promise<string> {
  const h = await headers();
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || h.get("x-real-ip")?.trim() || "unknown";
}

/** Keyed hash, so the table never holds a raw IP or email and can't be reversed by guessing. */
function bucket(secret: string, action: AuthAction, kind: "ip" | "email", value: string): string {
  const digest = createHmac("sha256", secret).update(value).digest("hex");
  return `${action}:${kind}:${digest}`;
}

/**
 * Records one attempt for this visitor and email, and returns false when either is over its
 * limit. Lets the attempt through if the service key isn't set or the check itself fails, so an
 * outage here never locks everyone out; Supabase's own limits still apply then.
 */
export async function allowAuthAttempt(action: AuthAction, email: string): Promise<boolean> {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const admin = createAdminClient();
  if (!secret || !admin) return true;
  const limits = LIMITS[action];
  const checks: [string, [number, number]][] = [
    [bucket(secret, action, "ip", await visitorIp()), limits.ip],
    [bucket(secret, action, "email", email.toLowerCase()), limits.email],
  ];
  for (const [key, [max, windowSec]] of checks) {
    const { data, error } = await admin.rpc("auth_rate_check", {
      p_bucket: key,
      p_max: max,
      p_window_sec: windowSec,
    });
    if (error) {
      console.warn("[auth] rate limit check failed", error.code);
      return true;
    }
    if (data === false) return false;
  }
  return true;
}

/**
 * Checks the Turnstile token the form sent. Skipped when TURNSTILE_SECRET_KEY isn't set (local
 * development). Only a clear "no" from Cloudflare refuses; if Cloudflare can't be reached the
 * attempt goes on to the rate limits.
 */
export async function passesHumanCheck(formData: FormData): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  const token = String(formData.get("cf-turnstile-response") ?? "");
  if (!token || token.length > 2048) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.warn("[auth] Turnstile check unavailable", res.status);
      return true;
    }
    const body = (await res.json()) as { success?: boolean };
    return body.success === true;
  } catch {
    console.warn("[auth] Turnstile check unavailable");
    return true;
  }
}
