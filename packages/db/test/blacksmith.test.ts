import { equipmentPlan, parseExport } from "@builderqueue/core";
import { afterEach, expect, test } from "vitest";
import { createImportService, importExport, loadBlacksmithPlan, saveBlacksmithPlan } from "../src";
import { fixtureText } from "./fixture";
import { adminClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();
const cleanup: string[] = [];
afterEach(async () => {
  for (const id of cleanup.splice(0)) {
    expect((await adminClient(env!).auth.admin.deleteUser(id)).error).toBeNull();
  }
});

test.skipIf(!env)(
  "Blacksmith plans are owner-only, versioned, and follow import and undo",
  async () => {
    const owner = await testUser(env!);
    cleanup.push(owner.id);
    const other = await testUser(env!);
    cleanup.push(other.id);
    const now = Math.floor(Date.now() / 1000);
    const fixture = JSON.parse(fixtureText);
    const initial = await importExport(
      owner.client,
      JSON.stringify({ ...fixture, timestamp: now }),
    );
    if (!initial.ok) throw Error(initial.error.message);
    const account = initial.accountId;
    const exportedAt = new Date(now * 1000).toISOString();
    const plan = {
      revision: 0,
      priorities: [
        { id: 90000001, target: 9 },
        { id: 90000061, target: 15 },
      ],
      balances: { shiny: 0, glowy: 200, starry: null },
    };
    await expect(saveBlacksmithPlan(other.client, account, exportedAt, plan)).rejects.toMatchObject(
      { message: "account_not_found" },
    );
    expect(await saveBlacksmithPlan(owner.client, account, exportedAt, plan)).toBe(1);
    expect((await loadBlacksmithPlan(other.client, account)).priorities).toEqual([]);
    expect((await loadBlacksmithPlan(owner.client, account)).balances).toEqual(plan.balances);
    const reversed = { ...plan, revision: 1, priorities: [...plan.priorities].reverse() };
    const raced = await Promise.allSettled([
      saveBlacksmithPlan(owner.client, account, exportedAt, reversed),
      saveBlacksmithPlan(owner.client, account, exportedAt, { ...plan, revision: 1 }),
    ]);
    expect(raced.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
    expect(raced.filter(({ status }) => status === "rejected")).toHaveLength(1);
    const saved = await loadBlacksmithPlan(owner.client, account);

    const admin = adminClient(env!);
    const chat = 182901002;
    await admin
      .from("profiles")
      .update({ telegram_chat_id: chat })
      .eq("user_id", owner.id)
      .throwOnError();
    const equipment = fixture.equipment.map((item: { data: number; lvl: number }) =>
      item.data === 90000001 ? { ...item, lvl: 9 } : item,
    );
    const next = await createImportService(admin)(
      owner.id,
      JSON.stringify({ ...fixture, equipment, timestamp: now + 60 }),
      { kind: "telegram", chatId: chat },
    );
    if (!next.ok || !next.snapshotId) throw Error("Could not import with undo");
    await expect(
      saveBlacksmithPlan(owner.client, account, exportedAt, saved),
    ).rejects.toMatchObject({ message: "blacksmith_changed" });
    const queue = async () => {
      const { data } = await owner.client
        .from("accounts")
        .select("raw_export")
        .eq("id", account)
        .single()
        .throwOnError();
      const parsed = parseExport(data.raw_export);
      if (!parsed.ok) throw Error("Could not parse export");
      return equipmentPlan(parsed.value, saved.priorities).queue.map(({ id }) => id);
    };
    expect(await queue()).toEqual([90000061]);
    expect(
      (
        await admin
          .rpc("undo_village_import", {
            p_user: owner.id,
            p_chat: chat,
            p_snapshot: next.snapshotId,
          })
          .throwOnError()
      ).data,
    ).toBe(true);
    expect(await queue()).toEqual(saved.priorities.map(({ id }) => id));
    expect(await loadBlacksmithPlan(owner.client, account)).toEqual(saved);
  },
);

test.skipIf(!env)("allows five active priorities and retains fulfilled entries", async () => {
  const owner = await testUser(env!);
  cleanup.push(owner.id);
  const now = Math.floor(Date.now() / 1000);
  const fixture = JSON.parse(fixtureText);
  const imported = await importExport(owner.client, JSON.stringify({ ...fixture, timestamp: now }));
  if (!imported.ok) throw Error(imported.error.message);
  const exportedAt = new Date(now * 1000).toISOString();
  const candidates = fixture.equipment.slice(0, 6) as { data: number; lvl: number }[];
  const active = candidates.map(({ data, lvl }) => ({ id: data, target: lvl + 1 }));
  const plan = {
    revision: 0,
    priorities: active,
    balances: { shiny: null, glowy: null, starry: null },
  };
  await expect(
    saveBlacksmithPlan(owner.client, imported.accountId, exportedAt, plan),
  ).rejects.toMatchObject({ message: "blacksmith_priority_limit" });
  const completed = { id: candidates[5]!.data, target: candidates[5]!.lvl };
  const five = { ...plan, priorities: [...active.slice(0, 5), completed] };
  expect(await saveBlacksmithPlan(owner.client, imported.accountId, exportedAt, five)).toBe(1);
  expect((await loadBlacksmithPlan(owner.client, imported.accountId)).priorities).toEqual(
    five.priorities,
  );
});
