import "server-only";
import { cocApiBase, createCocService } from "@builderqueue/coc";
import { createAdminClient } from "./supabase/admin";

let cached: ReturnType<typeof createCocService> | null = null;

/**
 * In-process Clash lookups for the hosted site, so it needs no gateway machine. Set
 * COC_API_TOKEN (a developer key) and COC_API_BASE (RoyaleAPI's proxy, whose IP the key lists).
 * null when unset; the route then uses COC_GATEWAY_URL or the cached profile.
 */
export function hostedCocService() {
  if (cached) return cached;
  const token = process.env.COC_API_TOKEN;
  const client = createAdminClient();
  if (!token || !client) return null;
  cached = createCocService({ client, token, base: cocApiBase(process.env.COC_API_BASE) });
  return cached;
}
