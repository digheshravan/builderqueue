import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../src/database.types";

interface LocalEnv {
  url: string;
  anonKey: string;
  serviceKey: string;
}

/** Local Supabase connection from env, or from `supabase status`. null when not running. */
export function localSupabase(): LocalEnv | null {
  if (
    process.env.SUPABASE_TEST_URL &&
    process.env.SUPABASE_TEST_ANON_KEY &&
    process.env.SUPABASE_TEST_SERVICE_KEY
  ) {
    return {
      url: process.env.SUPABASE_TEST_URL,
      anonKey: process.env.SUPABASE_TEST_ANON_KEY,
      serviceKey: process.env.SUPABASE_TEST_SERVICE_KEY,
    };
  }
  try {
    const out = execSync("pnpm exec supabase status -o json", {
      cwd: new URL("../../..", import.meta.url).pathname,
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 15_000,
    }).toString();
    const s = JSON.parse(out.slice(out.indexOf("{"))) as Record<string, string>;
    if (!s.API_URL || !s.ANON_KEY || !s.SERVICE_ROLE_KEY) return null;
    if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(s.API_URL)) return null; // local only
    return { url: s.API_URL, anonKey: s.ANON_KEY, serviceKey: s.SERVICE_ROLE_KEY };
  } catch {
    return null;
  }
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export function adminClient(env: LocalEnv) {
  return createClient<Database>(env.url, env.serviceKey, opts);
}

export function anonClient(env: LocalEnv) {
  return createClient<Database>(env.url, env.anonKey, opts);
}

/** Creates a throwaway confirmed user and returns a client signed in as them. */
export async function testUser(
  env: LocalEnv,
): Promise<{ id: string; client: SupabaseClient<Database> }> {
  const email = `test-${randomUUID()}@builderqueue.test`;
  const password = randomUUID();
  const admin = adminClient(env);
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw error ?? new Error("createUser failed");
  const client = anonClient(env);
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password });
  if (signInErr) throw signInErr;
  return { id: data.user.id, client };
}
