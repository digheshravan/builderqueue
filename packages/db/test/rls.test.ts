import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { importExport } from "../src/importExport";
import { fixtureText } from "./fixture";
import { adminClient, anonClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();

describe.skipIf(!env)("database (local Supabase)", () => {
  let a: Awaited<ReturnType<typeof testUser>>;
  let b: Awaited<ReturnType<typeof testUser>>;
  let accountA = "";

  beforeAll(async () => {
    a = await testUser(env!);
    b = await testUser(env!);
  });

  afterAll(async () => {
    const admin = adminClient(env!);
    for (const u of [a, b]) if (u) await admin.auth.admin.deleteUser(u.id);
  });

  test("signup creates a profile with defaults", async () => {
    const { data } = await a.client.from("profiles").select("*").single();
    expect(data).toMatchObject({
      user_id: a.id,
      timezone: "Asia/Kolkata",
      sleep_start: "00:30:00",
      warn_hours: 24,
      quiet: false,
    });
  });

  test("importing the fixture creates the account and 16 lanes", async () => {
    const r = await importExport(a.client, fixtureText);
    expect(r.ok ? null : r.error).toBeNull();
    if (!r.ok) return;
    expect(r.created).toBe(true);
    expect(r.summary.busyBuilders).toBe(6);
    expect(r.summary.eventBuilder.busy).toBe(true);
    accountA = r.accountId;

    const { data: acc } = await a.client.from("accounts").select("*").eq("id", accountA).single();
    expect(acc).toMatchObject({
      tag: "#LR829QJQP",
      nickname: "#LR829QJQP",
      th_level: 19,
      builder_count: 6,
    });
    expect(new Date(acc!.last_export_at!).toISOString()).toBe("2026-12-07T08:31:25.000Z");

    const { data: lanes } = await a.client
      .from("lanes")
      .select("*")
      .eq("account_id", accountA)
      .order("kind")
      .order("slot");
    expect(lanes).toHaveLength(16);
    const b1 = lanes!.find((l) => l.kind === "builder" && l.slot === 1)!;
    expect(b1).toMatchObject({
      current_item_id: 1000071,
      current_from_level: 12,
      flags: { helper_recurrent: true },
    });
    expect(new Date(b1.finish_at!).toISOString()).toBe("2026-12-12T02:47:34.000Z");
  });

  test("re-import updates in place and keeps queued items", async () => {
    const { data: lane } = await a.client
      .from("lanes")
      .select("id")
      .eq("account_id", accountA)
      .eq("kind", "builder")
      .eq("slot", 3)
      .single();
    const { error: qErr } = await adminClient(env!).from("queue_items").insert({
      lane_id: lane!.id,
      position: 1,
      item_id: 1000108,
      target_level: 2,
      resource: "gold",
      cost: 1,
      duration_sec: 60,
    });
    expect(qErr).toBeNull();

    const r = await importExport(a.client, fixtureText);
    expect(r.ok && r.created).toBe(false);
    expect(r.ok && r.accountId).toBe(accountA);

    const { count } = await a.client
      .from("lanes")
      .select("*", { count: "exact", head: true })
      .eq("account_id", accountA);
    expect(count).toBe(16);
    const { data: items } = await a.client
      .from("queue_items")
      .select("lane_id")
      .eq("lane_id", lane!.id);
    expect(items).toHaveLength(1);
  });

  test("invalid input is rejected before touching the database", async () => {
    const r = await importExport(a.client, "{nope");
    expect(r).toMatchObject({ ok: false, error: { code: "invalid_json" } });
  });

  test("user B cannot read user A's data", async () => {
    for (const table of ["accounts", "lanes", "queue_items", "loot", "reminders"] as const) {
      const { data, error } = await b.client.from(table).select("*");
      expect(error).toBeNull();
      expect(data, table).toEqual([]);
    }
    const { data: profiles } = await b.client.from("profiles").select("user_id");
    expect(profiles).toEqual([{ user_id: b.id }]);
  });

  test("user B cannot write into user A's account", async () => {
    const { data: upd } = await b.client
      .from("accounts")
      .update({ nickname: "pwned" })
      .eq("id", accountA)
      .select();
    expect(upd).toEqual([]);

    const { error: laneErr } = await b.client
      .from("lanes")
      .insert({ account_id: accountA, kind: "builder", slot: 99 });
    expect(laneErr?.code).toBe("42501");

    const { data: laneA } = await a.client
      .from("lanes")
      .select("id")
      .eq("account_id", accountA)
      .limit(1)
      .single();
    const { error: qErr } = await b.client.from("queue_items").insert({
      lane_id: laneA!.id,
      position: 1,
      item_id: 1,
      target_level: 1,
      resource: "gold",
      cost: 0,
      duration_sec: 0,
    });
    expect(qErr?.code).toBe("42501");

    const { error: lootErr } = await b.client.from("loot").insert({ account_id: accountA });
    expect(lootErr?.code).toBe("42501");

    const { data: del } = await b.client.from("accounts").delete().eq("id", accountA).select();
    expect(del).toEqual([]);
    const { data: still } = await a.client
      .from("accounts")
      .select("nickname")
      .eq("id", accountA)
      .single();
    expect(still?.nickname).toBe("#LR829QJQP");
  });

  test("the same tag imported by B is B's own account", async () => {
    const r = await importExport(b.client, fixtureText);
    expect(r.ok && r.created).toBe(true);
    expect(r.ok && r.accountId).not.toBe(accountA);
  });

  test("B cannot attach reminders on B's account to A's lane or queue item", async () => {
    const { data: accB } = await b.client.from("accounts").select("id").single();
    const accountB = accB!.id;
    const { data: laneA } = await a.client
      .from("lanes")
      .select("id")
      .eq("account_id", accountA)
      .eq("kind", "builder")
      .eq("slot", 3)
      .single();
    const { data: itemA } = await a.client
      .from("queue_items")
      .select("id")
      .eq("lane_id", laneA!.id)
      .single();
    const base = {
      account_id: accountB,
      type: "free",
      due_at: "2026-12-14T03:19:10Z",
      send_at: "2026-12-14T03:19:10Z",
    };

    const { error: e1 } = await b.client.from("reminders").insert({ ...base, lane_id: laneA!.id });
    expect(e1?.code).toBe("42501");
    const { error: e2 } = await b.client
      .from("reminders")
      .insert({ ...base, queue_item_id: itemA!.id });
    expect(e2?.code).toBe("42501");

    const { data: laneB } = await b.client
      .from("lanes")
      .select("id")
      .eq("account_id", accountB)
      .limit(1)
      .single();
    // Reminders are written only by the server; direct inserts are refused even on B's own lane.
    const { error: own } = await b.client.from("reminders").insert({ ...base, lane_id: laneB!.id });
    expect(own?.code).toBe("42501");
  });

  test("direct writes are limited to the edits the app makes", async () => {
    const denied = async (p: PromiseLike<{ error: { code?: string } | null }>) =>
      expect((await p).error?.code).toBe("42501");
    await denied(
      a.client
        .from("accounts")
        .insert({ user_id: a.id, tag: "#ZZZ", nickname: "X", builder_count: 6 }),
    );
    await denied(a.client.from("accounts").update({ raw_export: {} }).eq("id", accountA));
    await denied(a.client.from("lanes").insert({ account_id: accountA, kind: "builder", slot: 9 }));
    await denied(a.client.from("lanes").update({ finish_at: null }).eq("account_id", accountA));
    // The edits the app does make still work.
    expect(
      (await a.client.from("accounts").update({ nickname: "Renamed" }).eq("id", accountA)).error,
    ).toBeNull();
    expect(
      (
        await a.client
          .from("lanes")
          .update({ reminders_muted_job: null })
          .eq("account_id", accountA)
      ).error,
    ).toBeNull();
  });

  test("users can edit settings but not Telegram fields", async () => {
    const { error } = await a.client
      .from("profiles")
      .update({ timezone: "Europe/London" })
      .eq("user_id", a.id);
    expect(error).toBeNull();
    const { error: chatErr } = await a.client
      .from("profiles")
      .update({ telegram_chat_id: 123 })
      .eq("user_id", a.id);
    expect(chatErr?.code).toBe("42501");
    const { error: codeErr } = await a.client
      .from("profiles")
      .update({ telegram_link_code: "chosen" })
      .eq("user_id", a.id);
    expect(codeErr?.code).toBe("42501");
  });

  test("anonymous clients see nothing and cannot import", async () => {
    const anon = anonClient(env!);
    const { data, error } = await anon.from("accounts").select("*");
    expect(data ?? []).toEqual([]);
    expect(error === null || error.code === "42501").toBe(true);
    const r = await importExport(anon, fixtureText);
    expect(r.ok).toBe(false);
  });
});
