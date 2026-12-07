import "server-only";
import type { Database } from "@builderqueue/db";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { supabaseAnonKey, supabaseUrl } from "../env";

/** Supabase client bound to the request's session cookies (RLS applies as the user). */
export async function createClient() {
  const cookieStore = await cookies();
  // supabase-js reads Date.now() while loading the session; tell Cache Components that
  // request-time IO follows so it isn't captured during prerendering.
  await io();
  return createServerClient<Database>(supabaseUrl(), supabaseAnonKey(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(toSet) {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there; the proxy refreshes them.
        }
      },
    },
  });
}
