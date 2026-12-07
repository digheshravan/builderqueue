import { expect, test } from "vitest";
import { loadAccountAvailability } from "../src";
import { adminClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();

test.skipIf(!env)(
  "availability merges owned lanes chronologically and hides unused slots",
  async () => {
    const owner = await testUser(env!);
    const other = await testUser(env!);
    const now = 1796700000;
    const iso = (delta: number) => new Date((now + delta) * 1000).toISOString();
    try {
      expect(await loadAccountAvailability(owner.client, owner.id, now)).toEqual([]);
      const { data: accounts } = await owner.client
        .from("accounts")
        .insert([
          { user_id: owner.id, tag: "#AAA", nickname: "Main", builder_count: 1 },
          { user_id: owner.id, tag: "#BBB", nickname: "Alt", builder_count: 1 },
        ])
        .select("id,tag")
        .throwOnError();
      const main = accounts.find((a) => a.tag === "#AAA")!.id;
      const alt = accounts.find((a) => a.tag === "#BBB")!.id;
      await owner.client
        .from("lanes")
        .insert([
          { account_id: main, kind: "builder", slot: 1, finish_at: iso(200) },
          { account_id: main, kind: "builder", slot: 2 },
          { account_id: main, kind: "helper", slot: 1, finish_at: iso(50) },
          { account_id: alt, kind: "builder", slot: 1, finish_at: iso(100) },
          { account_id: alt, kind: "lab", slot: 1 },
        ])
        .throwOnError();
      const lanes = await loadAccountAvailability(owner.client, owner.id, now);
      expect(
        lanes.map(({ accountId, kind, slot, freeAt }) => [accountId, kind, slot, freeAt]),
      ).toEqual([
        [alt, "lab", 1, now],
        [alt, "builder", 1, now + 100],
        [main, "builder", 1, now + 200],
      ]);
      expect(await loadAccountAvailability(other.client, owner.id, now)).toEqual([]);
    } finally {
      for (const user of [owner, other])
        expect((await adminClient(env!).auth.admin.deleteUser(user.id)).error).toBeNull();
    }
  },
);
