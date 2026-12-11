import { afterAll, beforeAll, describe, expect, test } from "vitest";
import {
  importExport,
  regenerateReminders,
  removeQueueItem,
  reorderQueue,
  overrideQueueItem,
  setBuilderCount,
} from "../src";
import { adminClient, localSupabase, testUser } from "./supabase";
import { fixtureText } from "./fixture";

const env = localSupabase();
describe.skipIf(!env)("reminder regeneration (local Supabase)", () => {
  let owner: Awaited<ReturnType<typeof testUser>>;
  let other: typeof owner;
  let accountId: string;
  let laneId: string;
  const now = Math.floor(Date.now() / 1000);
  const futureExport = JSON.stringify({ ...JSON.parse(fixtureText), timestamp: now });
  beforeAll(async () => {
    owner = await testUser(env!);
    other = await testUser(env!);
    const result = await importExport(owner.client, futureExport);
    if (!result.ok) throw Error(result.error.message);
    accountId = result.accountId;
    const { data } = await owner.client
      .from("lanes")
      .select("id")
      .eq("kind", "builder")
      .eq("slot", 1)
      .single()
      .throwOnError();
    laneId = data.id;
  });
  afterAll(async () => {
    for (const user of [owner, other])
      if (user) await adminClient(env!).auth.admin.deleteUser(user.id);
  });
  async function rows() {
    const { data } = await owner.client
      .from("reminders")
      .select("*")
      .eq("lane_id", laneId)
      .order("type")
      .throwOnError();
    return data;
  }

  test("import plans helpers, and concurrent regeneration leaves one row per occurrence", async () => {
    const { data } = await owner.client
      .from("reminders")
      .select("type")
      .eq("type", "helper")
      .throwOnError();
    expect(data.length).toBeGreaterThan(0);
    const before = await rows();
    expect(before.some((r) => r.type === "free")).toBe(true);
    await Promise.all([1, 2].map(() => regenerateReminders(owner.client, { laneId }, now)));
    expect((await rows()).map((r) => [r.type, r.occurrence])).toEqual(
      before.map((r) => [r.type, r.occurrence]),
    );
  });

  test("stale writes and another user's replacement cannot clear the lane", async () => {
    const args = { p_lane: laneId, p_revision: -1, p_rows: [] };
    expect((await owner.client.rpc("replace_lane_reminders", args)).data).toBe(false);
    expect((await other.client.rpc("replace_lane_reminders", args)).error).toBeTruthy();
    expect((await rows()).length).toBeGreaterThan(0);
  });

  test("reorder, override and removal refresh a snoozed free alert and preserve sent history", async () => {
    const c = owner.client;
    const initial = await rows();
    const warn = initial.find((r) => r.type === "warn")!;
    const free = initial.find((r) => r.type === "free")!;
    const deadline = new Date((now + 3600) * 1000).toISOString();
    await adminClient(env!)
      .from("reminders")
      .update({ status: "sent" })
      .eq("id", warn.id)
      .throwOnError();
    await adminClient(env!)
      .from("reminders")
      .update({ status: "snoozed", snooze_count: 2, send_at: deadline })
      .eq("id", free.id)
      .throwOnError();
    expect(
      (await adminClient(env!).from("reminders").update({ snooze_count: 4 }).eq("id", free.id))
        .error?.code,
    ).toBe("23514");
    const { data: items } = await adminClient(env!)
      .from("queue_items")
      .insert(
        [1, 2].map((position) => ({
          lane_id: laneId,
          position,
          item_id: 1000108,
          target_level: 2,
          resource: "gold",
          duration_sec: 60,
          cost: 1,
        })),
      )
      .select("id,position")
      .order("position")
      .throwOnError();
    const ids = items.map((q) => q.id).reverse();
    expect(await reorderQueue(c, { laneId, ids })).toEqual({ ok: true });
    expect(await overrideQueueItem(c, { id: ids[0]!, durationSec: 120, cost: 42 })).toEqual({
      ok: true,
    });
    const updated = (await rows()).find((r) => r.id === free.id)!;
    expect(updated).toMatchObject({
      status: "snoozed",
      snooze_count: 2,
      queue_item_id: ids[0],
      payload: { next: { cost: 42 } },
    });
    expect(Date.parse(updated.send_at)).toBe(Date.parse(deadline));
    for (const id of ids) expect(await removeQueueItem(c, id)).toEqual({ ok: true });
    expect(await rows()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: warn.id, status: "sent" }),
        expect.objectContaining({
          id: free.id,
          queue_item_id: null,
          payload: expect.objectContaining({ next: null }),
        }),
      ]),
    );
    await adminClient(env!)
      .from("lanes")
      .update({ finish_at: null })
      .eq("id", laneId)
      .throwOnError();
    await regenerateReminders(c, { laneId }, now);
    expect((await rows()).find((r) => r.id === free.id)?.status).toBe("cancelled");
  });

  test("a retry after midnight retains the wake delivery and removes deleted item payloads", async () => {
    const c = owner.client;
    const finish = Date.parse("2030-01-01T22:00:00Z") / 1000; // 03:30 Kolkata
    await adminClient(env!)
      .from("lanes")
      .update({ finish_at: new Date(finish * 1000).toISOString() })
      .eq("id", laneId)
      .throwOnError();
    const { data: item } = await adminClient(env!)
      .from("queue_items")
      .insert({
        lane_id: laneId,
        position: 1,
        item_id: 1000108,
        target_level: 2,
        cost: 1,
        resource: "gold",
        duration_sec: 60,
      })
      .select("id")
      .single()
      .throwOnError();
    await regenerateReminders(c, { laneId }, finish - 86400);
    await c.from("queue_items").delete().eq("id", item.id).throwOnError();
    await regenerateReminders(c, { laneId }, finish + 60);
    const pending = (await rows()).filter((r) => r.status === "pending");
    expect(pending).toHaveLength(1);
    expect(pending[0]).toMatchObject({
      type: "free",
      queue_item_id: null,
      payload: { next: null },
    });
    expect(Date.parse(pending[0]!.send_at)).toBe(Date.parse("2030-01-02T02:15:00Z"));
  });

  test("settings refresh all owned accounts and builder count clears its dirty lanes", async () => {
    const c = owner.client;
    const second = await importExport(
      c,
      JSON.stringify({ ...JSON.parse(futureExport), tag: "#ABC123" }),
    );
    expect(second.ok).toBe(true);
    await c
      .from("profiles")
      .update({ warn_kinds: ["lab"] })
      .eq("user_id", owner.id)
      .throwOnError();
    await regenerateReminders(c, { userId: owner.id }, now);
    const { data } = await c
      .from("reminders")
      .select("account_id,lanes!inner(kind)")
      .eq("type", "warn")
      .eq("lanes.kind", "lab")
      .throwOnError();
    expect(new Set(data.map((r) => r.account_id)).size).toBe(2);
    expect(await setBuilderCount(c, { accountId, count: 5 })).toEqual({ ok: true });
    const dirty = await c.from("lanes").select("id").eq("reminders_dirty", true).throwOnError();
    expect(dirty.data).toEqual([]);
  });
});
