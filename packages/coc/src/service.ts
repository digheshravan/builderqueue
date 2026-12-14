import {
  cocPlayerProfile,
  cocTag,
  cocUpstreamPlayer,
  cocVerificationToken,
  type CocProfile,
  type CocProfileResult,
} from "@builderqueue/core";
import type { Database } from "@builderqueue/db";
import type { SupabaseClient } from "@supabase/supabase-js";

type Client = SupabaseClient<Database>;
type StoredProfile = { profile: CocProfile; fetchedAt: string };
export type CocReply = { status: number; body: unknown };

/** The official Clash of Clans API. Keys work only from the IPs listed on them. */
export const OFFICIAL_COC_API = "https://api.clashofclans.com/v1";
/**
 * RoyaleAPI's proxy for hosts without a fixed IP (such as Vercel): list its IP 45.79.218.79 on
 * the key, and requests are forwarded to the official API.
 */
export const ROYALEAPI_COC_PROXY = "https://cocproxy.royaleapi.dev/v1";
const freshFor = 10 * 60 * 1000;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** The API base to use: https only, no trailing slash. Throws on anything else. */
export function cocApiBase(value: string | undefined) {
  if (!value) return OFFICIAL_COC_API;
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
    throw new Error("COC_API_BASE must be a plain https URL.");
  return url.href.replace(/\/$/, "");
}

/**
 * Clash profile lookups and ownership checks, shared by the self-hosted gateway (an HTTP server on
 * loopback) and the hosted website (called in-process). Profiles are cached in the database for
 * ten minutes; `userId` must already be authenticated by the caller.
 */
export function createCocService({
  client,
  token,
  base = OFFICIAL_COC_API,
  request = fetch,
  clock = Date.now,
}: {
  client: Client;
  token: string;
  base?: string;
  request?: typeof fetch;
  clock?: () => number;
}) {
  if (!token) throw new Error("Clash API token is missing.");
  const players = `${cocApiBase(base)}/players/`;
  const inflight = new Map<string, Promise<StoredProfile | null>>();

  async function call(tag: string, verification?: string) {
    return request(players + encodeURIComponent(tag) + (verification ? "/verifytoken" : ""), {
      method: verification ? "POST" : "GET",
      headers: {
        authorization: `Bearer ${token}`,
        accept: "application/json",
        ...(verification ? { "content-type": "application/json" } : {}),
      },
      body: verification ? JSON.stringify({ token: verification }) : undefined,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
  }

  async function cached(tag: string) {
    const { data } = await client
      .from("coc_profile_cache")
      .select("profile,fetched_at")
      .eq("tag", tag)
      .maybeSingle()
      .throwOnError();
    const parsed = cocPlayerProfile.safeParse(data?.profile);
    return parsed.success && data?.fetched_at
      ? { profile: parsed.data, fetchedAt: data.fetched_at }
      : null;
  }

  async function refresh(tag: string, now: string): Promise<StoredProfile | null> {
    const { data: claimed } = await client
      .rpc("claim_coc_profile_refresh", { p_tag: tag, p_now: now })
      .throwOnError();
    if (!claimed) {
      const current = await cached(tag);
      return current && clock() - Date.parse(current.fetchedAt) < freshFor ? current : null;
    }
    try {
      const response = await call(tag);
      if (!response.ok) return null;
      const player = cocUpstreamPlayer.safeParse(await response.json());
      if (!player.success || player.data.tag !== tag) return null;
      const fetchedAt = new Date(clock()).toISOString();
      await client
        .from("coc_profile_cache")
        .update({ profile: player.data, fetched_at: fetchedAt })
        .eq("tag", tag)
        .throwOnError();
      return { profile: player.data, fetchedAt };
    } catch {
      return null;
    }
  }

  async function profile(tag: string, verified: boolean): Promise<CocProfileResult> {
    const saved = await cached(tag);
    if (saved && clock() - Date.parse(saved.fetchedAt) < freshFor)
      return { status: "available", ...saved, verified };

    let pending = inflight.get(tag);
    if (!pending) {
      pending = refresh(tag, new Date(clock()).toISOString()).finally(() => inflight.delete(tag));
      inflight.set(tag, pending);
    }
    const updated = await pending;
    if (updated) return { status: "available", ...updated, verified };
    return {
      status: "unavailable",
      profile: saved?.profile ?? null,
      fetchedAt: saved?.fetchedAt ?? null,
      verified,
    };
  }

  /** One request: `{ operation: "profile" | "verify", userId, tag, token? }`. */
  async function handle(body: Record<string, unknown> | null): Promise<CocReply> {
    const tag = cocTag.safeParse(body?.tag);
    if (
      !tag.success ||
      typeof body?.userId !== "string" ||
      !uuid.test(body.userId) ||
      (body.operation !== "profile" && body.operation !== "verify")
    )
      return { status: 400, body: { error: "invalid_request" } };
    const userId = body.userId;
    const { data: account } = await client
      .from("accounts")
      .select("id,coc_verified_at")
      .eq("user_id", userId)
      .eq("tag", tag.data)
      .maybeSingle()
      .throwOnError();
    if (!account) return { status: 404, body: { error: "not_found" } };

    if (body.operation === "profile") {
      const result = await profile(tag.data, !!account.coc_verified_at);
      return { status: result.status === "available" ? 200 : 503, body: result };
    }

    const verification = cocVerificationToken.safeParse(body.token);
    if (!verification.success) return { status: 400, body: { error: "invalid_request" } };
    const { data: allowed } = await client
      .rpc("claim_coc_verification", { p_user: userId })
      .throwOnError();
    if (!allowed) return { status: 429, body: { error: "verification_rate_limited" } };
    const response = await call(tag.data, verification.data);
    if (!response.ok) return { status: 503, body: { error: "coc_unavailable" } };
    const payload = (await response.json()) as { status?: unknown } | null;
    if (payload?.status === "invalid") return { status: 422, body: { error: "invalid_token" } };
    if (payload?.status !== "ok") return { status: 503, body: { error: "coc_unavailable" } };
    const { data: updated } = await client
      .from("accounts")
      .update({ coc_verified_at: new Date(clock()).toISOString() })
      .eq("id", account.id)
      .eq("user_id", userId)
      .eq("tag", tag.data)
      .select("id")
      .maybeSingle()
      .throwOnError();
    return updated
      ? { status: 200, body: { verified: true } }
      : { status: 404, body: { error: "not_found" } };
  }

  return { handle };
}
