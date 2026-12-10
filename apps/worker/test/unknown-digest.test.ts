import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { adminClient, localSupabase, testUser } from "../../../packages/db/test/supabase";
import { renderUnknownDigest, sendUnknownDigest } from "../src/unknown-digest";

test("digest lists each ID with its section, count and first-seen date", () => {
  const text = renderUnknownDigest(
    [
      {
        item_id: 90000062,
        section: "equipment",
        first_seen_at: "2026-12-10T16:05:23Z",
        seen_count: 3,
      },
      {
        item_id: 1000999,
        section: "buildings",
        first_seen_at: "2026-12-11T01:00:00Z",
        seen_count: 1,
      },
    ],
    5,
  );
  expect(text).toContain("5 new unknown item IDs");
  expect(text).toContain("• equipment 90000062: seen in 3 imports since 2026-12-10");
  expect(text).toContain("• buildings 1000999: seen in 1 import since 2026-12-11");
  expect(text).toContain("…and 3 more");
});

const env = localSupabase();
describe.skipIf(!env)("unknown-item digest with local Supabase and fake Telegram", () => {
  const admin = env ? adminClient(env) : null!;
  let owner: Awaited<ReturnType<typeof testUser>>;
  let email = "";
  const ids = [97000001, 97000002];
  const sent: { chat: number | string; text: string }[] = [];
  let fail = false;
  const api = {
    sendMessage: async (chat: number | string, text: string) => {
      if (fail) throw new Error("telegram down");
      sent.push({ chat, text });
      return {} as never;
    },
  };
  // Real unknown rows in the local DB: restore their notified_at afterwards.
  let saved: { item_id: number; section: string; notified_at: string | null }[] = [];

  beforeAll(async () => {
    saved = (await admin.from("unknown_items").select("item_id,section,notified_at").throwOnError())
      .data;
    await admin
      .from("unknown_items")
      .update({ notified_at: null })
      .gte("item_id", 0)
      .throwOnError();
    owner = await testUser(env!);
    email = (await admin.auth.admin.getUserById(owner.id)).data.user!.email!;
    await admin
      .from("profiles")
      .update({ telegram_chat_id: 515151 })
      .eq("user_id", owner.id)
      .throwOnError();
    await admin
      .rpc("record_unknown_items", {
        p_items: ids.map((item_id) => ({ item_id, section: "equipment" })),
      })
      .throwOnError();
  });
  afterAll(async () => {
    await admin.from("unknown_items").delete().in("item_id", ids);
    // Rows another test file inserted meanwhile may carry the fake 2030 stamp: clear it.
    await admin
      .from("unknown_items")
      .update({ notified_at: null })
      .gte("notified_at", "2029-01-01");
    for (const r of saved)
      await admin
        .from("unknown_items")
        .update({ notified_at: r.notified_at })
        .eq("item_id", r.item_id)
        .eq("section", r.section);
    if (owner) await admin.auth.admin.deleteUser(owner.id);
  });

  test("sends once a day to the owner's chat and marks rows reported", async () => {
    const now = new Date("2030-01-01T00:00:00Z");
    expect(await sendUnknownDigest(admin, api, "nobody@builderqueue.test", now)).toBe(0);
    expect(sent).toEqual([]);

    fail = true;
    expect(await sendUnknownDigest(admin, api, email, now)).toBe(0);
    fail = false;
    const { data: pending } = await admin
      .from("unknown_items")
      .select("notified_at")
      .in("item_id", ids)
      .throwOnError();
    expect(pending.every((r) => r.notified_at === null)).toBe(true);

    expect(await sendUnknownDigest(admin, api, email, now)).toBeGreaterThanOrEqual(2);
    expect(sent).toHaveLength(1);
    expect(sent[0]!.chat).toBe(515151);
    for (const id of ids) expect(sent[0]!.text).toContain(`equipment ${id}`);

    // A new ID the same day waits for the next day's digest.
    await admin
      .rpc("record_unknown_items", { p_items: [{ item_id: ids[0], section: "helpers" }] })
      .throwOnError();
    const later = (hours: number) => new Date(now.getTime() + hours * 3600_000);
    expect(await sendUnknownDigest(admin, api, email, later(1))).toBe(0);
    expect(await sendUnknownDigest(admin, api, email, later(25))).toBeGreaterThanOrEqual(1);
    expect(sent[1]!.text).toContain(`helpers ${ids[0]}`);
  });
});
