import { cocProfileResult, cocTag, cocVerificationToken } from "@builderqueue/core";
import { createClient } from "@/lib/supabase/server";

const headers = { "cache-control": "private, no-store" };
const unavailable = {
  status: "unavailable",
  profile: null,
  fetchedAt: null,
  verified: false,
} as const;
const json = (body: unknown, status: number) => Response.json(body, { status, headers });

async function forward(request: Request, context: RouteContext<"/api/coc/players/[tag]">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return json({ error: "unauthorized" }, 401);
  const tag = cocTag.safeParse((await context.params).tag);
  if (!tag.success) return json({ error: "invalid_tag" }, 400);
  const playerTag = tag.data;
  const { data: account, error } = await supabase
    .from("accounts")
    .select("id,coc_verified_at")
    .eq("user_id", user.id)
    .eq("tag", tag.data)
    .maybeSingle();
  if (error) return json(unavailable, 503);
  if (!account) return json({ error: "not_found" }, 404);

  const operation = request.method === "POST" ? "verify" : "profile";
  let verification: string | undefined;
  if (operation === "verify") {
    // The browser sends a tiny JSON body. Bound bytes independently of Content-Length.
    const reader = request.body?.getReader();
    if (!reader) return json({ error: "invalid_request" }, 400);
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 512) return json({ error: "invalid_request" }, 400);
        text += decoder.decode(value, { stream: true });
      }
      const payload = JSON.parse(text + decoder.decode()) as { token?: unknown } | null;
      const parsed = cocVerificationToken.safeParse(payload?.token);
      if (!parsed.success) return json({ error: "invalid_request" }, 400);
      verification = parsed.data;
    } catch {
      return json({ error: "invalid_request" }, 400);
    } finally {
      await reader.cancel().catch(() => {});
    }
  }

  async function fallback() {
    if (operation === "verify") return json({ error: "coc_unavailable" }, 503);
    const { data } = await supabase.rpc("read_coc_cached_profile", { p_tag: playerTag });
    const saved = cocProfileResult.safeParse(data);
    // 200: an unavailable profile is an expected state (the body's status says so), not a failure.
    return json(
      saved.success ? saved.data : { ...unavailable, verified: !!account?.coc_verified_at },
      200,
    );
  }
  try {
    const endpoint = new URL(process.env.COC_GATEWAY_URL ?? "");
    if (
      endpoint.protocol !== "https:" &&
      !(endpoint.protocol === "http:" && endpoint.hostname === "127.0.0.1")
    )
      return fallback();
    const secret = process.env.COC_INTERNAL_SECRET;
    if (!secret) return fallback();
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
      body: JSON.stringify({ operation, userId: user.id, tag: playerTag, token: verification }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (operation === "verify") {
      if (
        response.ok &&
        ((await response.json()) as { verified?: unknown } | null)?.verified === true
      )
        return json({ verified: true }, 200);
      if (response.status === 422) return json({ error: "invalid_token" }, 422);
      if (response.status === 429) return json({ error: "verification_rate_limited" }, 429);
      return json({ error: "coc_unavailable" }, 503);
    }
    const result = cocProfileResult.safeParse(await response.json());
    if (result.success) return json(result.data, 200);
  } catch {
    // Never expose networking errors with request headers or bodies.
  }
  return fallback();
}

export const GET = forward;
export const POST = forward;
