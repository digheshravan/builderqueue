import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { importExport } from "../src/importExport";
import { recordUnknownItems } from "../src/unknownItems";
import { fixtureText } from "./fixture";
import { adminClient, anonClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();
const KNOWN_MISSING = [90000062, 90000063];

describe.skipIf(!env)("unknown_items (local Supabase)", () => {
  let user: Awaited<ReturnType<typeof testUser>>;
  const admin = env ? adminClient(env) : null!;

  beforeAll(async () => {
    user = await testUser(env!);
  });
  afterAll(async () => {
    if (user) await admin.auth.admin.deleteUser(user.id);
  });

  const counts = async () => {
    const { data } = await admin
      .from("unknown_items")
      .select("item_id,section,seen_count")
      .in("item_id", KNOWN_MISSING)
      .throwOnError();
    return new Map(data.map((r) => [`${r.section}:${r.item_id}`, r.seen_count]));
  };

  test("importing the sample export logs its unknown equipment IDs once per import", async () => {
    const before = await counts();
    const r = await importExport(user.client, fixtureText);
    expect(r.ok ? null : r.error).toBeNull();
    if (!r.ok) return;
    // Today: exactly the two new equipment IDs (shrinks once a data sync names them).
    expect(KNOWN_MISSING).toEqual(expect.arrayContaining(r.unknownItems.map((u) => u.itemId)));
    expect(r.unknownItems.every((u) => u.section === "equipment")).toBe(true);

    await recordUnknownItems(admin, r.unknownItems);
    const after = await counts();
    for (const u of r.unknownItems) {
      const key = `${u.section}:${u.itemId}`;
      expect(after.get(key)).toBe((before.get(key) ?? 0) + 1);
    }
  });

  test("normal users can't read, write or call the logger", async () => {
    for (const client of [user.client, anonClient(env!)]) {
      const read = await client.from("unknown_items").select("*");
      expect(read.data ?? []).toEqual([]);
      const write = await client
        .from("unknown_items")
        .insert({ item_id: 99999999, section: "equipment" });
      expect(write.error).not.toBeNull();
      const rpc = await client.rpc("record_unknown_items", {
        p_items: [{ item_id: 99999999, section: "equipment" }],
      });
      expect(rpc.error).not.toBeNull();
      const owner = await client.rpc("owner_telegram_chat", { p_email: "x@example.test" });
      expect(owner.error).not.toBeNull();
    }
    const { data } = await admin.from("unknown_items").select("item_id").eq("item_id", 99999999);
    expect(data).toEqual([]);
  });

  test("owner_telegram_chat finds the linked chat by email (service role only)", async () => {
    const { data: u } = await admin.auth.admin.getUserById(user.id);
    const email = u.user!.email!;
    expect((await admin.rpc("owner_telegram_chat", { p_email: email })).data).toBeNull();
    await admin
      .from("profiles")
      .update({ telegram_chat_id: 424242 })
      .eq("user_id", user.id)
      .throwOnError();
    const { data, error } = await admin.rpc("owner_telegram_chat", {
      p_email: email.toUpperCase(),
    });
    expect(error).toBeNull();
    expect(data).toBe(424242);
  });
});
