import { queueOptions, staticData } from "@builderqueue/core";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { importExport } from "../src/importExport";
import { loadAccountPlan } from "../src/plan";
import { addQueueItem, overrideQueueItem, removeQueueItem } from "../src/queue";
import { fixtureText, parsedFixture } from "./fixture";
import { adminClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();

describe.skipIf(!env)("queue RPCs (local Supabase)", () => {
  let a: Awaited<ReturnType<typeof testUser>>;
  let b: Awaited<ReturnType<typeof testUser>>;
  let account = "";

  beforeAll(async () => {
    a = await testUser(env!);
    b = await testUser(env!);
    const r = await importExport(a.client, fixtureText);
    if (!r.ok) throw new Error(r.error.message);
    account = r.accountId;
  });

  afterAll(async () => {
    const admin = adminClient(env!);
    for (const u of [a, b]) if (u) await admin.auth.admin.deleteUser(u.id);
  });

  const laneId = async (slot: number, kind = "builder") => {
    const { data } = await a.client
      .from("lanes")
      .select("id")
      .eq("account_id", account)
      .eq("kind", kind)
      .eq("slot", slot)
      .single();
    return data!.id;
  };

  const add = (client: typeof a.client, lane: string, item: number, maxCopies = 1) =>
    client.rpc("add_queue_item", {
      p_lane_id: lane,
      p_item_id: item,
      p_target_level: 2,
      p_resource: "gold",
      p_cost: 100,
      p_duration_sec: 60,
      p_max_copies: maxCopies,
    });

  const queue = async (lane: string) => {
    const { data } = await a.client
      .from("queue_items")
      .select("id, item_id, position")
      .eq("lane_id", lane)
      .order("position");
    return data!;
  };

  test("addQueueItem takes cost and duration from static data, not the caller", async () => {
    const lane = await laneId(4);
    const options = queueOptions(parsedFixture(), staticData, "builder", []);
    const option = options.find((o) => o.copies === 1)!;
    const input = { laneId: lane, itemId: option.itemId, targetLevel: option.targetLevel };
    expect(await addQueueItem(a.client, input)).toEqual({ ok: true });
    expect(await addQueueItem(a.client, { ...input, laneId: await laneId(5) })).toMatchObject({
      ok: false,
      message: "That upgrade is already queued.",
    });
    expect(
      await addQueueItem(a.client, { ...input, laneId: await laneId(1, "lab") }),
    ).toMatchObject({ ok: false });
    expect(await addQueueItem(b.client, input)).toMatchObject({ ok: false });

    const plan = await loadAccountPlan(a.client, account);
    const stored = plan!.lanes.find((l) => l.id === lane)!.queue[0]!;
    expect(stored).toMatchObject({ cost: option.cost, durationSec: option.durationSec });
    expect(await loadAccountPlan(b.client, account)).toBeNull();

    expect(
      await overrideQueueItem(b.client, { id: stored.id, cost: 1, durationSec: 1 }),
    ).toMatchObject({ ok: false });
    expect(await overrideQueueItem(a.client, { id: stored.id, cost: 1, durationSec: 60 })).toEqual({
      ok: true,
    });
    expect(await removeQueueItem(b.client, stored.id)).toMatchObject({ ok: false });
    expect(await removeQueueItem(a.client, stored.id)).toEqual({ ok: true });
  });

  test("at most 3 per lane", async () => {
    const lane = await laneId(1);
    for (const item of [11, 12, 13]) expect((await add(a.client, lane, item)).error).toBeNull();
    expect((await add(a.client, lane, 14)).error?.message).toBe("queue_full");
  });

  test("an item can't be queued more often than it has copies, on any lane", async () => {
    const lane = await laneId(2);
    expect((await add(a.client, lane, 11)).error?.message).toBe("already_queued");
    expect((await add(a.client, lane, 11, 2)).error).toBeNull();
  });

  test("concurrent adds can't overfill a lane", async () => {
    const lane = await laneId(3);
    const results = await Promise.all([21, 22, 23, 24, 25].map((i) => add(a.client, lane, i)));
    expect(results.filter((r) => r.error === null)).toHaveLength(3);
    expect((await queue(lane)).map((q) => q.position)).toEqual([1, 2, 3]);
  });

  test("reorder rewrites positions and rejects a stale list", async () => {
    const lane = await laneId(1);
    const ids = (await queue(lane)).map((q) => q.id);
    const reversed = [...ids].reverse();
    const { error } = await a.client.rpc("reorder_queue", { p_lane_id: lane, p_ids: reversed });
    expect(error).toBeNull();
    expect((await queue(lane)).map((q) => q.id)).toEqual(reversed);
    const stale = await a.client.rpc("reorder_queue", { p_lane_id: lane, p_ids: ids.slice(1) });
    expect(stale.error?.message).toBe("queue_changed");
  });

  test("another user can't add, reorder or change the builder count", async () => {
    const lane = await laneId(1);
    expect((await add(b.client, lane, 99)).error?.message).toBe("lane_not_found");
    const ids = (await queue(lane)).map((q) => q.id);
    const r = await b.client.rpc("reorder_queue", { p_lane_id: lane, p_ids: ids });
    expect(r.error?.message).toBe("lane_not_found");
    const c = await b.client.rpc("set_builder_count", { p_account_id: account, p_count: 1 });
    expect(c.error?.message).toBe("account_not_found");
  });

  test("a chosen builder count is capped at six and survives a re-import", async () => {
    const count = async () => {
      const { data } = await a.client
        .from("accounts")
        .select("builder_count")
        .eq("id", account)
        .single();
      return data!.builder_count;
    };
    // The event builder is its own lane, so a seventh main builder is refused.
    const seven = await a.client.rpc("set_builder_count", { p_account_id: account, p_count: 7 });
    expect(seven.error).not.toBeNull();
    await a.client.rpc("set_builder_count", { p_account_id: account, p_count: 5 });
    await importExport(a.client, fixtureText);
    expect(await count()).toBe(5);
  });

  test("re-import keeps a job, and its queue, on the lane it was on", async () => {
    // Pretend builders 1 and 2 were stored the other way round.
    const one = await laneId(1);
    const two = await laneId(2);
    const { data: before } = await a.client
      .from("lanes")
      .select("id, current_item_id, current_from_level, finish_at")
      .in("id", [one, two]);
    const row = (id: string) => before!.find((l) => l.id === id)!;
    for (const [id, other] of [
      [one, two],
      [two, one],
    ] as const) {
      const { current_item_id, current_from_level, finish_at } = row(other);
      await adminClient(env!)
        .from("lanes")
        .update({ current_item_id, current_from_level, finish_at })
        .eq("id", id);
    }
    await importExport(a.client, fixtureText);
    const { data: after } = await a.client
      .from("lanes")
      .select("id, current_item_id")
      .in("id", [one, two]);
    expect(after!.find((l) => l.id === one)!.current_item_id).toBe(row(two).current_item_id);
    expect((await queue(one)).length).toBe(3);
  });
});
