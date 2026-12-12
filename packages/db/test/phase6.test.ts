import { afterEach, expect, test } from "vitest";
import {
  importExport,
  loadLoot,
  overrideQueueItem,
  refreshAfterSave,
  regenerateReminders,
  saveLoot,
} from "../src";
import { fixtureText } from "./fixture";
import { adminClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();
const users: string[] = [];
async function owner() {
  const user = await testUser(env!);
  users.push(user.id);
  return user.client;
}
afterEach(async () => {
  if (!env) return;
  for (const id of users.splice(0))
    expect((await adminClient(env).auth.admin.deleteUser(id)).error).toBeNull();
});

test.skipIf(!env)(
  "imports are monotonic and stale planning snapshots cannot consume a queue item",
  async () => {
    const c = await owner();
    const initial = await importExport(c, fixtureText);
    if (!initial.ok) throw Error(initial.error.message);
    const { data: before } = await c
      .from("lanes")
      .select("id,reminder_revision")
      .eq("account_id", initial.accountId)
      .throwOnError();
    const original = JSON.parse(fixtureText);
    const { data: q } = await adminClient(env!)
      .from("queue_items")
      .insert({
        lane_id: before[0]!.id,
        position: 1,
        item_id: 1000108,
        target_level: 2,
        resource: "gold",
        cost: 100,
        duration_sec: 60,
      })
      .select("id")
      .single()
      .throwOnError();
    const newer = { ...original, timestamp: original.timestamp + 60 };
    const stale = await c.rpc("reconcile_import", {
      p_tag: original.tag,
      p_th: 19,
      p_count: 7,
      p_at: new Date(newer.timestamp * 1000).toISOString(),
      p_raw: newer,
      p_lanes: [],
      p_snapshot: Object.fromEntries(before.map((l) => [l.id, l.reminder_revision])),
      p_started: [q.id],
    });
    // Users can't call the inner import step directly; only commit_village_import reaches it.
    expect(stale.error?.code).toBe("42501");
    const applied = await importExport(c, JSON.stringify(newer));
    expect(applied).toMatchObject({ ok: true, created: false });
    expect(await importExport(c, fixtureText)).toMatchObject({
      ok: false,
      error: { code: "older_export" },
    });
    expect(await importExport(c, JSON.stringify({ ...newer, other: true }))).toMatchObject({
      ok: false,
      error: { code: "same_export_time" },
    });
    expect(await importExport(c, JSON.stringify(newer))).toMatchObject({
      ok: true,
      diff: { completed: [], started: [], boosted: [], newUnplanned: [] },
    });
    expect(
      (await c.from("queue_items").select("status").eq("id", q.id).single().throwOnError()).data
        .status,
    ).toBe("queued");
  },
);

test.skipIf(!env)(
  "loot updates preserve rates, enforce ownership and regenerate warning estimates",
  async () => {
    const c = await owner();
    const other = await owner();
    // Keep the running job ahead of the real clock used by post-save regeneration.
    const now = Math.floor(Date.now() / 1000);
    const currentExport = JSON.stringify({ ...JSON.parse(fixtureText), timestamp: now });
    const initial = await importExport(c, currentExport);
    if (!initial.ok) throw Error(initial.error.message);
    const accountId = initial.accountId;
    const { data: l } = await c
      .from("lanes")
      .select("id,finish_at")
      .eq("account_id", accountId)
      .eq("kind", "builder")
      .eq("slot", 1)
      .single()
      .throwOnError();
    await adminClient(env!)
      .from("queue_items")
      .insert({
        lane_id: l.id,
        position: 1,
        item_id: 1000108,
        target_level: 2,
        resource: "gold",
        cost: 100,
        duration_sec: 60,
      })
      .throwOnError();
    await saveLoot(c, { account_id: accountId, gold: 0, gold_rate: 4, storage_gold: 80 });
    expect((await loadLoot(c, accountId))?.balances).toMatchObject({
      gold: { amount: 0, rate: 4 },
      elixir: { amount: null },
      dark_elixir: { amount: null },
    });
    await saveLoot(c, { account_id: accountId, gold: 5, elixir: 0, dark: 0 });
    expect((await loadLoot(c, accountId))?.balances.gold).toEqual({
      amount: 5,
      rate: 4,
      capacity: 80,
    });
    expect(await loadLoot(other, accountId)).toBeNull();
    await expect(saveLoot(other, { account_id: accountId, gold: 99 })).rejects.toMatchObject({
      code: "42501",
    });
    await regenerateReminders(c, { accountId }, now);
    const { data: warn } = await c
      .from("reminders")
      .select("payload")
      .eq("lane_id", l.id)
      .eq("type", "warn")
      .single()
      .throwOnError();
    expect(warn.payload).toMatchObject({ loot: { exceedsCapacity: true, status: "red" } });
    const readWarning = async () =>
      (
        await c
          .from("reminders")
          .select("payload")
          .eq("lane_id", l.id)
          .eq("type", "warn")
          .eq("status", "pending")
          .single()
          .throwOnError()
      ).data.payload;
    await saveLoot(c, { account_id: accountId, gold: 70, gold_rate: 0 });
    expect(await refreshAfterSave(c, { accountId })).toBeUndefined();
    expect(await readWarning()).toMatchObject({
      loot: { resource: "gold", cost: 100, projected: 70, shortfall: 30 },
    });
    const { data: item } = await c
      .from("queue_items")
      .select("id")
      .eq("lane_id", l.id)
      .single()
      .throwOnError();
    expect(await overrideQueueItem(c, { id: item.id, cost: 50, durationSec: 60 })).toEqual({
      ok: true,
    });
    expect(await readWarning()).toMatchObject({
      loot: { cost: 50, projected: 70, shortfall: 0, status: "green" },
    });
  },
);
