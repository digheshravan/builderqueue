import { expect, test } from "vitest";
import { loadAccountAvailability, loadVillageAvailability } from "../src";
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
      const { data: accounts } = await adminClient(env!)
        .from("accounts")
        .insert([
          {
            user_id: owner.id,
            tag: "#AAA",
            nickname: "Main",
            builder_count: 1,
            th_level: 19,
            last_export_at: iso(-200),
          },
          { user_id: owner.id, tag: "#BBB", nickname: "Alt", builder_count: 1 },
          { user_id: owner.id, tag: "#CCC", nickname: "No export", builder_count: 1 },
        ])
        .select("id,tag")
        .throwOnError();
      const main = accounts.find((a) => a.tag === "#AAA")!.id;
      const alt = accounts.find((a) => a.tag === "#BBB")!.id;
      await adminClient(env!)
        .from("lanes")
        .insert([
          { account_id: main, kind: "builder", slot: 1, finish_at: iso(200) },
          { account_id: main, kind: "builder", slot: 2 },
          { account_id: main, kind: "helper", slot: 1, finish_at: iso(50) },
          // The Alchemist only has a level: never shown as a timed lane.
          {
            account_id: main,
            kind: "helper",
            slot: 3,
            current_item_id: 93000002,
            current_from_level: 7,
          },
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

      const villages = await loadVillageAvailability(owner.client, owner.id, now);
      expect(villages).toHaveLength(3);
      expect(villages.find((village) => village.id === main)).toMatchObject({
        tag: "#AAA",
        townHall: 19,
        exportedAt: now - 200,
        verified: false,
        lanes: [
          { kind: "builder", slot: 1, finishAt: now + 200, queued: 0 },
          { kind: "helper", slot: 1, finishAt: now + 50, queued: 0 },
        ],
      });
      expect(villages.find((village) => village.tag === "#CCC")).toMatchObject({
        exportedAt: null,
        lanes: [],
      });
      expect(await loadVillageAvailability(other.client, owner.id, now)).toEqual([]);
    } finally {
      for (const user of [owner, other])
        expect((await adminClient(env!).auth.admin.deleteUser(user.id)).error).toBeNull();
    }
  },
);
