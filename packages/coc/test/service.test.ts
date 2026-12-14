import { randomInt } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { adminClient, localSupabase, testUser } from "../../db/test/supabase";
import { cocApiBase, createCocService, OFFICIAL_COC_API, ROYALEAPI_COC_PROXY } from "../src";

describe("cocApiBase", () => {
  test("defaults to the official API and accepts plain https addresses", () => {
    expect(cocApiBase(undefined)).toBe(OFFICIAL_COC_API);
    expect(cocApiBase("")).toBe(OFFICIAL_COC_API);
    expect(cocApiBase(`${ROYALEAPI_COC_PROXY}/`)).toBe(ROYALEAPI_COC_PROXY);
  });

  test("rejects addresses that could leak the key or downgrade it", () => {
    expect(() => cocApiBase("http://cocproxy.royaleapi.dev/v1")).toThrow();
    expect(() => cocApiBase("https://user:pass@example.com/v1")).toThrow();
    expect(() => cocApiBase("https://example.com/v1?x=1")).toThrow();
    expect(() => cocApiBase("not a url")).toThrow();
  });
});

const env = localSupabase();
describe.skipIf(!env)("Clash service through a proxy", () => {
  let owner: Awaited<ReturnType<typeof testUser>>;
  const tag = "#" + randomInt(0x100000, 0xffffff).toString(16).toUpperCase();
  const client = () => adminClient(env!);
  const urls: string[] = [];
  const request = vi.fn<typeof fetch>(async (url) => {
    urls.push(String(url));
    return Response.json({
      tag,
      name: "Proxy village",
      townHallLevel: 15,
      expLevel: 100,
      trophies: 3000,
      heroes: [],
    });
  });
  beforeAll(async () => {
    owner = await testUser(env!);
    await client()
      .from("accounts")
      .insert({ user_id: owner.id, tag, nickname: tag, builder_count: 1 })
      .throwOnError();
  });
  afterAll(async () => {
    await client().from("coc_profile_cache").delete().eq("tag", tag).throwOnError();
    if (owner) expect((await client().auth.admin.deleteUser(owner.id)).error).toBeNull();
  });

  test("sends lookups to the configured proxy and returns the profile with its name", async () => {
    const service = createCocService({
      client: client(),
      token: "fake-key",
      base: ROYALEAPI_COC_PROXY,
      request,
    });
    const reply = await service.handle({ operation: "profile", userId: owner.id, tag });
    expect(reply.status).toBe(200);
    expect(reply.body).toMatchObject({ status: "available", profile: { name: "Proxy village" } });
    expect(urls).toEqual([`${ROYALEAPI_COC_PROXY}/players/${encodeURIComponent(tag)}`]);
  });
});
