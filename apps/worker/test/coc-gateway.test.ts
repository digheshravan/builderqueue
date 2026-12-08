import { once } from "node:events";
import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { adminClient, localSupabase, testUser } from "../../../packages/db/test/supabase";
import { createCocGateway } from "../src/coc-gateway";

const env = localSupabase();
describe.skipIf(!env)("Clash gateway through local Supabase", () => {
  let owner: Awaited<ReturnType<typeof testUser>>;
  let stranger: typeof owner;
  const tag = "#" + randomInt(0x100000, 0xffffff).toString(16).toUpperCase();
  const secret = "s".repeat(64);
  const apiKey = "fake-supercell-key";
  const badge = "https://api-assets.clashofclans.com/badges/70/sample.png";
  const league = "https://api-assets.clashofclans.com/leagues/72/sample.png";
  let now = Date.now();
  let failure = false;
  let origin: string;
  const client = () => adminClient(env!);
  const originFetch = vi.fn<typeof fetch>(async (url, options) => {
    expect(String(url)).toMatch(new RegExp("/players/%23" + tag.slice(1)));
    expect(new Headers(options?.headers).get("authorization")).toBe(`Bearer ${apiKey}`);
    if (failure) throw new Error("simulated timeout with internal credentials");
    if (options?.method === "POST") {
      const { token } = JSON.parse(String(options.body));
      return Response.json({ status: token === "testvalid" ? "ok" : "invalid" });
    }
    return Response.json({
      tag,
      name: "Fixture village",
      townHallLevel: 19,
      expLevel: 200,
      trophies: 5000,
      clan: { tag: "#ABC", name: "Fixture clan", badgeUrls: { small: badge } },
      leagueTier: { name: "Fixture league", iconUrls: { small: league } },
      heroes: [{ name: "Test hero", level: 2, village: "home" }],
      unused: "unused field",
      token: apiKey,
    });
  });
  let server: ReturnType<typeof createCocGateway>;
  beforeAll(async () => {
    owner = await testUser(env!);
    stranger = await testUser(env!);
    await owner.client
      .from("accounts")
      .insert({ user_id: owner.id, tag, nickname: "Village", builder_count: 1 })
      .throwOnError();
    server = createCocGateway({
      client: client(),
      token: apiKey,
      secret,
      clock: () => now,
      request: originFetch,
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("No test gateway address");
    origin = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    server?.close();
    await client().from("coc_profile_cache").delete().eq("tag", tag).throwOnError();
    for (const user of [owner, stranger])
      if (user) expect((await client().auth.admin.deleteUser(user.id)).error).toBeNull();
  });
  const send = (body: object, key = secret) =>
    fetch(origin + "/internal/coc", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const profile = () => ({ operation: "profile", userId: owner.id, tag });
  test("authenticates, scopes ownership, coalesces misses, caches profiles and keeps stale data on timeout", async () => {
    expect((await send(profile(), "wrong")).status).toBe(401);
    expect((await send({ ...profile(), userId: stranger.id })).status).toBe(404);
    expect((await send({ ...profile(), tag: "%23ABC" })).status).toBe(400);
    expect(originFetch).toHaveBeenCalledTimes(0);
    const replies = await Promise.all([send(profile()), send(profile())]);
    for (const response of replies) {
      expect(response.status).toBe(200);
      const value = await response.json();
      expect(value).toMatchObject({
        status: "available",
        profile: { clan: { badgeUrls: { small: badge } }, league: { iconUrls: { small: league } } },
      });
      expect(JSON.stringify(value)).not.toContain(apiKey);
      expect(JSON.stringify(value)).not.toContain("unused field");
    }
    now += 599999;
    expect((await send(profile())).status).toBe(200);
    expect(originFetch).toHaveBeenCalledTimes(1);
    now++;
    expect((await send(profile())).status).toBe(200);
    expect(originFetch).toHaveBeenCalledTimes(2);
    now += 600000;
    failure = true;
    const stale = await send(profile());
    expect(stale.status).toBe(503);
    expect(await stale.json()).toMatchObject({ status: "unavailable", profile: { tag } });
    expect((await send(profile())).status).toBe(503);
    expect(originFetch).toHaveBeenCalledTimes(3);
    expect(
      (await owner.client.rpc("read_coc_cached_profile", { p_tag: tag }).throwOnError()).data,
    ).toMatchObject({ status: "unavailable", profile: { tag } });
    expect(
      (await stranger.client.rpc("read_coc_cached_profile", { p_tag: tag }).throwOnError()).data,
    ).toBeNull();
    failure = false;
  });
  test("rejects verification spoofing, redacts tokens, and bounds attempts per user", async () => {
    const direct = await owner.client
      .from("accounts")
      .update({ coc_verified_at: new Date().toISOString() })
      .eq("tag", tag);
    expect(direct.error?.code).toBe("42501");
    const verify = (token: string) => send({ ...profile(), operation: "verify", token });
    const invalid = await verify("testinvalid");
    expect(invalid.status).toBe(422);
    expect(await invalid.text()).not.toContain("testinvalid");
    const valid = await verify("testvalid");
    expect(await valid.json()).toEqual({ verified: true });
    const { data } = await owner.client
      .from("accounts")
      .select("coc_verified_at")
      .eq("tag", tag)
      .single()
      .throwOnError();
    expect(data.coc_verified_at).toBeTruthy();
    for (let attempt = 0; attempt < 3; attempt++)
      expect((await verify("testinvalid")).status).toBe(422);
    expect((await verify("testvalid")).status).toBe(429);
    await owner.client.from("accounts").update({ tag: "#CHANGE1" }).eq("tag", tag).throwOnError();
    expect(
      (
        await owner.client
          .from("accounts")
          .select("coc_verified_at")
          .eq("tag", "#CHANGE1")
          .single()
          .throwOnError()
      ).data.coc_verified_at,
    ).toBeNull();
  });
});
