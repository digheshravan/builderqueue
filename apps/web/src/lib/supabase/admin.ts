import "server-only";
import type { Database } from "@builderqueue/db";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "../env";

/**
 * Service-role client for server actions that write service-only tables (unknown_items).
 * null when SUPABASE_SERVICE_ROLE_KEY isn't set; callers must treat that as "skip".
 * Never import this from client components (server-only enforces it).
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient<Database>(supabaseUrl(), key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
