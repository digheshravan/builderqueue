import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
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
const upstream = "https://api.clashofclans.com/v1/players/";
const freshFor = 10 * 60 * 1000;

function matchesSecret(header: string | undefined, secret: string) {
  const actual = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function requestBody(req: IncomingMessage) {
  const bytes: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 1024) {
      req.resume();
      return null;
    }
    bytes.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(bytes).toString("utf8")) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

export function createCocGateway({
  client,
  token,
  secret,
  request = fetch,
  clock = Date.now,
}: {
  client: Client;
  token: string;
  secret: string;
  request?: typeof fetch;
  clock?: () => number;
}) {
  if (secret.length < 32 || !token)
    throw new Error("Clash gateway is missing its server credentials.");
  const inflight = new Map<string, Promise<StoredProfile | null>>();

  async function call(tag: string, verification?: string) {
    return request(upstream + encodeURIComponent(tag) + (verification ? "/verifytoken" : ""), {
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

  async function handle(req: IncomingMessage, res: ServerResponse) {
    if (req.url !== "/internal/coc" || req.method !== "POST")
      return reply(res, 404, { error: "not_found" });
    if (!matchesSecret(req.headers.authorization, secret)) {
      req.resume();
      return reply(res, 401, { error: "unauthorized" });
    }
    const body = await requestBody(req);
    const tag = cocTag.safeParse(body?.tag);
    if (
      !tag.success ||
      typeof body?.userId !== "string" ||
      !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(body.userId) ||
      (body.operation !== "profile" && body.operation !== "verify")
    )
      return reply(res, 400, { error: "invalid_request" });
    const userId = body.userId;
    const { data: account } = await client
      .from("accounts")
      .select("id,coc_verified_at")
      .eq("user_id", userId)
      .eq("tag", tag.data)
      .maybeSingle()
      .throwOnError();
    if (!account) return reply(res, 404, { error: "not_found" });

    if (body.operation === "profile") {
      const result = await profile(tag.data, !!account.coc_verified_at);
      return reply(res, result.status === "available" ? 200 : 503, result);
    }

    const verification = cocVerificationToken.safeParse(body.token);
    if (!verification.success) return reply(res, 400, { error: "invalid_request" });
    const { data: allowed } = await client
      .rpc("claim_coc_verification", { p_user: userId })
      .throwOnError();
    if (!allowed) return reply(res, 429, { error: "verification_rate_limited" });
    const response = await call(tag.data, verification.data);
    if (!response.ok) return reply(res, 503, { error: "coc_unavailable" });
    const payload = (await response.json()) as { status?: unknown } | null;
    if (payload?.status === "invalid") return reply(res, 422, { error: "invalid_token" });
    if (payload?.status !== "ok") return reply(res, 503, { error: "coc_unavailable" });
    const { data: updated } = await client
      .from("accounts")
      .update({ coc_verified_at: new Date(clock()).toISOString() })
      .eq("id", account.id)
      .eq("user_id", userId)
      .eq("tag", tag.data)
      .select("id")
      .maybeSingle()
      .throwOnError();
    return updated ? reply(res, 200, { verified: true }) : reply(res, 404, { error: "not_found" });
  }

  return createServer({ requestTimeout: 12000, headersTimeout: 10000 }, (req, res) => {
    void handle(req, res).catch(() => reply(res, 503, { error: "coc_unavailable" }));
  });
}
