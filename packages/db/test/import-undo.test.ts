import { afterEach, expect, test } from "vitest";
import { createImportService, importExport, regenerateReminders } from "../src";
import { fixtureText, parsedFixture } from "./fixture";
import { adminClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();
const cleanup: string[] = [];
afterEach(async () => {
  for (const id of cleanup.splice(0))
    expect((await adminClient(env!).auth.admin.deleteUser(id)).error).toBeNull();
});

test.skipIf(!env)(
  "import cancels warnings for a closed lane and Undo restores prior lanes, queue and pending reminders",
  async () => {
    const owner = await testUser(env!);
    cleanup.push(owner.id);
    const admin = adminClient(env!);
    const chat = 182901001;
    await admin
      .from("profiles")
      .update({ telegram_chat_id: chat })
      .eq("user_id", owner.id)
      .throwOnError();
    const now = Math.floor(Date.now() / 1000);
    const input = JSON.parse(fixtureText);
    const initial = await importExport(owner.client, JSON.stringify({ ...input, timestamp: now }));
    if (!initial.ok) throw Error(initial.error.message);

    const c = owner.client;
    const account = initial.accountId;
    const getLanes = async () => {
      const { data } = await c
        .from("lanes")
        .select("*")
        .eq("account_id", account)
        .order("id")
        .throwOnError();
      return data.map(({ reminder_revision, ...row }) => {
        expect(reminder_revision).toBeGreaterThanOrEqual(0);
        return row;
      });
    };
    const getWarnings = async () =>
      (await c.from("reminders").select("*").eq("account_id", account).order("id").throwOnError())
        .data;
    const { data: lane } = await c
      .from("lanes")
      .select("id")
      .eq("account_id", account)
      .eq("kind", "builder")
      .eq("slot", 1)
      .single()
      .throwOnError();
    await adminClient(env!)
      .from("queue_items")
      .insert({
        lane_id: lane.id,
        position: 1,
        item_id: 1000108,
        target_level: 2,
        cost: 100,
        duration_sec: 60,
        resource: "gold",
      })
      .throwOnError();
    await regenerateReminders(c, { accountId: account }, now);
    const getQueue = async () =>
      (await c.from("queue_items").select("*").eq("lane_id", lane.id).throwOnError()).data;
    const before = {
      lanes: await getLanes(),
      queue: await getQueue(),
      reminders: await getWarnings(),
    };
    const pendingForLane = before.reminders.filter(
      (r) => r.lane_id === lane.id && ["warn", "free"].includes(r.type),
    );
    expect(pendingForLane).toHaveLength(2);

    const parsed = parsedFixture();
    const job = parsed.jobs.find((j) => j.laneKind === "builder")!;
    for (const entries of Object.values(input)) {
      if (!Array.isArray(entries)) continue;
      for (const entry of entries) if (entry?.data === job.itemId) delete entry.timer;
    }
    const result = await createImportService(admin)(
      owner.id,
      JSON.stringify({ ...input, timestamp: now + 60 }),
      { kind: "telegram", chatId: chat },
    );
    if (!result.ok) throw Error(result.error.message);
    expect(result.diff?.completed.some((x) => x.itemId === job.itemId)).toBe(true);
    const after = await getWarnings();
    for (const pending of pendingForLane)
      expect(after.find((r) => r.id === pending.id)?.status).toBe("cancelled");
    const args = { p_user: owner.id, p_chat: chat, p_snapshot: result.snapshotId! };
    expect((await admin.rpc("undo_village_import", args).throwOnError()).data).toBe(true);
    expect(await getLanes()).toEqual(before.lanes);
    expect(await getQueue()).toEqual(before.queue);
    expect(await getWarnings()).toEqual(before.reminders);
    expect((await admin.rpc("undo_village_import", args).throwOnError()).data).toBe(false);
    const next = await createImportService(admin)(
      owner.id,
      JSON.stringify({ ...input, timestamp: now + 60 }),
      { kind: "telegram", chatId: chat },
    );
    if (!next.ok) throw Error(next.error.message);
    const later = { ...args, p_snapshot: next.snapshotId! };
    await c.from("queue_items").update({ cost: 200 }).eq("lane_id", lane.id).throwOnError();
    expect((await admin.rpc("undo_village_import", later).throwOnError()).data).toBe(false);
    expect(await getQueue()).toEqual([expect.objectContaining({ cost: 200 })]);
  },
);
