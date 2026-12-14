import { randomInt } from "node:crypto";
import { beforeEach, afterEach, describe, expect, test, vi } from "vitest";
import type { Update, BotFullInfo } from "grammy/types";
import { laneJobKey } from "@builderqueue/core";
import { regenerateReminders, saveLoot } from "@builderqueue/db";
import { adminClient, localSupabase, testUser } from "../../db/test/supabase";
import { createBot } from "../src/bot";
import { deliver, repairDirtyLanes, editReceipt } from "../src/scheduler";
import { renderReminder } from "../src/messages";

const env = localSupabase();
describe.skipIf(!env)("Telegram worker with local Supabase and fake Telegram", () => {
  let owner: Awaited<ReturnType<typeof testUser>>;
  let stranger: typeof owner;
  let admin: ReturnType<typeof adminClient>;
  let bot: ReturnType<typeof createBot>;
  let chat: number;
  const site = "https://builderqueue.example";
  const calls: { method: string; payload: Record<string, unknown> }[] = [];
  let failSend = false;
  let failEdit = false;
  let onSend: (() => Promise<void>) | undefined;
  let seq = 100;
  let lane: string;
  let first: string;
  let second: string;
  let reminder: string;
  const claim = async () =>
    (await admin.rpc("claim_telegram_reminder", { p_user: owner.id }).maybeSingle().throwOnError())
      .data;
  const current = async () =>
    (await admin.from("reminders").select("*").eq("id", reminder).single().throwOnError()).data;
  const refresh = () => regenerateReminders(owner.client, { laneId: lane });
  async function link() {
    const { data: code } = await owner.client.rpc("issue_telegram_link").throwOnError();
    await command("/start " + code);
  }
  async function sendInitial() {
    await link();
    const row = (await claim())!;
    reminder = row.id;
    await deliver(admin, bot.api, site, row);
  }
  function command(text: string, who = chat) {
    return bot.handleUpdate({
      update_id: ++seq,
      message: {
        message_id: seq,
        date: 1,
        from: { id: who, is_bot: false, first_name: "Tester" },
        chat: { id: who, type: "private", first_name: "Tester" },
        text,
        entities: [{ type: "bot_command", offset: 0, length: text.split(" ")[0]!.length }],
      },
    } as Update);
  }
  function press(action: string, msg: number, callback = String(++seq), who = chat) {
    return bot.handleUpdate({
      update_id: ++seq,
      callback_query: {
        id: callback,
        chat_instance: "test",
        from: { id: who, is_bot: false, first_name: "Tester" },
        data: action.includes(":") ? action : action + ":" + reminder,
        message: {
          message_id: msg,
          date: 1,
          chat: { id: who, type: "private", first_name: "Tester" },
        },
      },
    } as Update);
  }
  function setupBot(site?: string) {
    const made = createBot("123:fake", admin, site);
    made.botInfo = {
      id: 123,
      is_bot: true,
      first_name: "BuilderQueue",
      username: "BuilderQueueBot",
    } as BotFullInfo;
    made.api.config.use(async (_prev, method, payload) => {
      calls.push({ method, payload: { ...payload } });
      if (failSend && method === "sendMessage") throw Error("simulated network interruption");
      if (failEdit && method === "editMessageText") throw Error("simulated edit failure");
      if (method === "sendMessage" && onSend) await onSend();
      const result =
        method === "sendMessage"
          ? { message_id: ++seq }
          : method === "getFile"
            ? { file_path: "documents/village.json" }
            : true;
      return { ok: true, result } as never;
    });
    return made;
  }
  beforeEach(async () => {
    chat = randomInt(1000000, 2000000000);
    calls.length = 0;
    failSend = false;
    failEdit = false;
    onSend = undefined;
    admin = adminClient(env!);
    owner = await testUser(env!);
    stranger = await testUser(env!);
    bot = setupBot();
    const c = owner.client;
    const { data: a } = await admin
      .from("accounts")
      .insert({ user_id: owner.id, tag: "#AAA", nickname: "Main", builder_count: 1 })
      .select("id")
      .single()
      .throwOnError();
    await admin
      .from("accounts")
      .insert({ user_id: owner.id, tag: "#BBB", nickname: "Alt", builder_count: 1 })
      .throwOnError();
    const finish = new Date(Math.floor(Date.now() / 1000) * 1000 - 1000).toISOString();
    const { data: l } = await admin
      .from("lanes")
      .insert({
        account_id: a.id,
        kind: "builder",
        slot: 1,
        finish_at: finish,
        current_item_id: 1000108,
        current_from_level: 1,
      })
      .select("id")
      .single()
      .throwOnError();
    lane = l.id;
    const { data: q } = await admin
      .from("queue_items")
      .insert(
        [1, 2].map((position) => ({
          lane_id: lane,
          position,
          item_id: 1000108,
          target_level: 2,
          cost: 100,
          duration_sec: 600,
          resource: "gold",
        })),
      )
      .select("id,position")
      .order("position")
      .throwOnError();
    first = q[0]!.id;
    second = q[1]!.id;
    await c
      .from("profiles")
      .update({ sleep_start: "00:00", sleep_end: "00:00" })
      .eq("user_id", owner.id)
      .throwOnError();
    await regenerateReminders(c, { laneId: lane }, Date.parse(finish) / 1000);
    reminder = (
      await c
        .from("reminders")
        .select("id")
        .eq("lane_id", lane)
        .eq("type", "free")
        .single()
        .throwOnError()
    ).data.id;
  });
  afterEach(async () => {
    vi.restoreAllMocks();
    for (const u of [owner, stranger])
      if (u) expect((await admin.auth.admin.deleteUser(u.id)).error).toBeNull();
  });
  test("one-time links expire, rotate and bind one private chat", async () => {
    expect(await claim()).toBeNull();
    const issue = async () => (await owner.client.rpc("issue_telegram_link").throwOnError()).data;
    const expired = await issue();
    await admin
      .from("profiles")
      .update({ telegram_code_expires_at: "2000-01-01" })
      .eq("user_id", owner.id)
      .throwOnError();
    const consume = (p_token: string) =>
      admin.rpc("consume_telegram_link", { p_chat: chat, p_token });
    expect((await consume(expired)).data).toBe(false);
    const rotated = await issue();
    const code = await issue();
    expect((await consume(rotated)).data).toBe(false);
    expect(
      (await owner.client.rpc("consume_telegram_link", { p_chat: chat, p_token: code })).error
        ?.code,
    ).toBe("42501");
    await command("/start " + code);
    expect(calls.at(-1)?.payload.text).toBe("Connected.");
    expect((await consume(code)).data).toBe(false);
    expect(
      (await consume((await stranger.client.rpc("issue_telegram_link").throwOnError()).data)).data,
    ).toBe(false);
  });
  test("disconnect affects only the caller and blocks a previously claimed delivery", async () => {
    await link();
    await otherChat();
    const row = await claim();
    if (!row) throw Error("expected a claim before disconnect");
    await owner.client.rpc("disconnect_telegram").throwOnError();
    const { data: retained } = await stranger.client
      .from("profiles")
      .select("telegram_chat_id")
      .single()
      .throwOnError();
    expect(retained.telegram_chat_id).toBe(chat + 1);
    const { data: context } = await admin
      .rpc("telegram_delivery_context", {
        p_id: row.id,
        p_token: row.claim_token!,
      })
      .throwOnError();
    expect(context).toEqual([]);
    const sent = calls.filter((call) => call.method === "sendMessage").length;
    await deliver(admin, bot.api, site, row);
    expect(calls.filter((call) => call.method === "sendMessage")).toHaveLength(sent);
    expect(await claim()).toBeNull();
    await link();
    expect(await claim()).toMatchObject({ id: row.id, status: "pending" });
  });

  async function otherChat() {
    const { data: code } = await stranger.client.rpc("issue_telegram_link").throwOnError();
    await command("/start " + code, chat + 1);
  }

  test("exports and files sent to the bot point to the website import page", async () => {
    await link();
    await bot.handleUpdate({
      update_id: ++seq,
      message: {
        message_id: seq,
        date: 1,
        text: '{"tag":"#AAA","timestamp":1',
        from: { id: chat, is_bot: false, first_name: "Tester" },
        chat: { id: chat, type: "private", first_name: "Tester" },
      },
    } as Update);
    expect(calls.at(-1)?.payload.text).toBe(
      "Imports happen on the website. Paste your export here: https://builderqueue.example/import",
    );
    const replies = calls.length;
    await bot.handleUpdate({
      update_id: ++seq,
      message: {
        message_id: seq,
        date: 1,
        text: '"buildings":[' + '{"data":1000001,"lvl":19},'.repeat(60),
        from: { id: chat, is_bot: false, first_name: "Tester" },
        chat: { id: chat, type: "private", first_name: "Tester" },
      },
    } as Update);
    expect(calls.length).toBe(replies);
    await bot.handleUpdate({
      update_id: ++seq,
      message: {
        message_id: seq,
        date: 1,
        from: { id: chat, is_bot: false, first_name: "Tester" },
        chat: { id: chat, type: "private", first_name: "Tester" },
        document: { file_id: "f", file_unique_id: "f", file_name: "village.txt", file_size: 10 },
      },
    } as Update);
    expect(calls.at(-1)?.payload.text).toContain("/import");
    expect(calls.some((c) => c.method === "getFile")).toBe(false);
  });

  test("commands scope accounts, show timers and pause delivery", async () => {
    await link();
    await command("/accounts");
    expect(calls.at(-1)?.payload.text).toContain("Alt (#BBB)");
    await command("/list");
    const listed = String(calls.at(-1)?.payload.text).split("\n");
    expect(listed).toContain("Alt (#BBB)");
    expect(listed.join("\n")).toContain("Builder 1");
    // Lanes follow the website's rule, so no lane name repeats within an account.
    expect(new Set(listed).size).toBe(listed.length);
    await command("/next");
    expect(calls.at(-1)?.payload.text).toContain("[Main]");
    await command("/help");
    expect(calls.at(-1)?.payload.text).toContain("/quiet");
    await command("/list", chat + 1);
    expect(calls.at(-1)?.payload.text).toContain("Link Telegram");
    await command("/quiet");
    await repairDirtyLanes(owner.client);
    expect(await claim()).toBeNull();
    await command("/quiet");
    expect(await claim()).toBeNull();
    await repairDirtyLanes(owner.client);
  });
  test("loot requires an owned tag in multi-account chats and validates every amount", async () => {
    await link();
    await command("/loot 14.2M 9.1M 210k");
    expect(calls.at(-1)?.payload.text).toContain("Choose an account");
    await command("/loot #AAA 1M -3 0");
    expect(calls.at(-1)?.payload.text).toContain("Use /loot");
    await command("/loot #CCC 1M 0 0");
    expect(calls.at(-1)?.payload.text).toContain("No matching account");
    await admin
      .from("lanes")
      .update({
        finish_at: new Date(Date.now() + 172800000).toISOString(),
      })
      .eq("id", lane)
      .throwOnError();
    await refresh();
    const warn = () =>
      owner.client
        .from("reminders")
        .select("payload")
        .eq("lane_id", lane)
        .eq("type", "warn")
        .eq("status", "pending")
        .single()
        .throwOnError();
    expect((await warn()).data.payload).toMatchObject({ loot: null });
    await command("/loot #AAA 14.2M 9.1M 210k");
    expect((await warn()).data.payload).toMatchObject({
      loot: { resource: "gold", cost: 100, projected: 14200000, status: "green" },
    });
    expect(calls.at(-1)?.payload.text).toContain("Loot saved for #AAA");
    const { data } = await owner.client
      .from("loot")
      .select("gold,elixir,dark,accounts(tag)")
      .throwOnError();
    expect(data).toEqual([
      { gold: 14200000, elixir: 9100000, dark: 210000, accounts: { tag: "#AAA" } },
    ]);
  });
  test("backfill blocks an overdue legacy warning until it is replaced and sends one forecast", async () => {
    await link();
    await saveLoot(owner.client, { account_id: (await current()).account_id, gold: 20 });
    const finish = Math.floor(Date.now() / 1000) + 600;
    await admin
      .from("lanes")
      .update({ finish_at: new Date(finish * 1000).toISOString() })
      .eq("id", lane)
      .throwOnError();
    await refresh();

    const warnings = () =>
      admin.from("reminders").select("*").eq("lane_id", lane).eq("type", "warn").throwOnError();
    const [old] = (await warnings()).data;
    if (!old) throw Error("expected an initial warning");
    const legacy = { ...(old.payload as Record<string, unknown>) };
    delete legacy.loot;
    await admin
      .from("reminders")
      .update({
        payload: legacy as typeof old.payload,
        send_at: "2000-01-01T00:00:00Z",
      })
      .eq("id", old.id)
      .throwOnError();
    const { data: laneBefore } = await admin
      .from("lanes")
      .select("reminder_revision")
      .eq("id", lane)
      .single()
      .throwOnError();
    // The backfill selects lanes with a pending warning and writes their existing revision.
    await admin
      .from("lanes")
      .update({ reminder_revision: laneBefore.reminder_revision })
      .eq("id", lane)
      .throwOnError();

    expect(await claim()).toBeNull();
    expect((await warnings()).data).toEqual([
      expect.objectContaining({ id: old.id, status: "pending" }),
    ]);
    await Promise.all([refresh(), refresh()]);
    const [replacement] = (await warnings()).data;
    expect((await warnings()).data).toHaveLength(1);
    expect(replacement).toMatchObject({
      occurrence: old.occurrence,
      status: "pending",
      payload: { loot: { projected: 20, shortfall: 80 } },
    });
    expect(replacement?.id).not.toBe(old.id);
    const claimed = await claim();
    expect(claimed?.id).toBe(replacement?.id);
    expect(await claim()).toBeNull();
    await deliver(admin, bot.api, site, claimed!);
    await refresh();
    expect(await claim()).toBeNull();
    expect((await warnings()).data).toEqual([
      expect.objectContaining({ id: replacement?.id, status: "sent" }),
    ]);
    expect(
      calls.filter(
        (call) => call.method === "sendMessage" && String(call.payload.text).includes("Forecast"),
      ),
    ).toEqual([
      expect.objectContaining({
        payload: expect.objectContaining({
          text: expect.stringContaining("Forecast 20 gold · short 80"),
        }),
      }),
    ]);
  });

  test("only one worker claims, regeneration preserves the lease, and expired claims recover", async () => {
    await link();
    const claims = (await Promise.all([claim(), claim()])).filter((r) => r !== null);
    expect(claims).toHaveLength(1);
    const row = claims[0]!;
    expect(row.lane_id).toBe(lane);
    reminder = row.id;
    await refresh();
    expect((await current()).claim_token).toBe(row.claim_token);
    expect(
      (await admin.rpc("telegram_delivery_context", { p_id: row.id, p_token: row.claim_token! }))
        .data,
    ).toHaveLength(0);
    await admin
      .from("reminders")
      .update({ lease_until: "2000-01-01" })
      .eq("id", row.id)
      .throwOnError();
    await repairDirtyLanes(owner.client);
    const recovered = await claim();
    expect(recovered).toBeTruthy();
    reminder = recovered!.id;
    failSend = true;
    await deliver(admin, bot.api, site, recovered!);
    failSend = false;
    expect((await current()).retry_at).toBeTruthy();
    expect(await claim()).toBeNull();
    await admin.from("reminders").update({ retry_at: null }).eq("id", reminder).throwOnError();
    onSend = refresh;
    await deliver(admin, bot.api, site, (await claim())!);
    onSend = undefined;
    await repairDirtyLanes(owner.client);
    expect(await current()).toMatchObject({ status: "sent", claim_token: null });
    expect(calls.at(-1)?.payload.text).toContain("[Main] Builder 1 is free");
  });
  test("a muted upgrade sends no completion reminder", async () => {
    await link();
    const { data: row } = await owner.client
      .from("lanes")
      .select("current_item_id,current_from_level,finish_at")
      .eq("id", lane)
      .single()
      .throwOnError();
    const key = laneJobKey({
      currentItemId: row.current_item_id,
      currentFromLevel: row.current_from_level,
      finishAt: Date.parse(row.finish_at!) / 1000,
    });
    await owner.client
      .from("lanes")
      .update({ reminders_muted_job: key })
      .eq("id", lane)
      .throwOnError();
    await repairDirtyLanes(owner.client);
    expect(await claim()).toBeNull();
    expect(calls.filter((c) => c.method === "sendMessage")).toHaveLength(1); // only "Connected."
  });
  test("completion names the village and the finished upgrade; /test sends a sample", async () => {
    await sendInitial();
    expect(calls.at(-1)?.payload.text).toMatch(/^\[Main\] Builder 1 is free — .+ L2 is done\./);
    calls.length = 0;
    await command("/test");
    const texts = calls
      .filter((c) => c.method === "sendMessage")
      .map((c) => String(c.payload.text));
    expect(texts[0]).toMatch(/^🔔 Test reminder\n\[Main\] Builder 1 is free — .+ L2 is done\./);
    expect(texts[1]).toBe("[Alt] Test: nothing is upgrading in this village.");
    expect(JSON.stringify(calls[0]!.payload.reply_markup)).not.toContain("callback_data");
  });
  test("rendering covers warnings, sleep heads-ups, helpers and the empty queue route", async () => {
    const row = await current();
    for (const [type, text] of [
      ["warn", "frees"],
      ["sleep_heads_up", "while you sleep"],
      ["helper", "is ready"],
    ]) {
      expect(renderReminder({ ...row, type: type! }, "UTC", "", site).text).toContain(text);
    }
    expect(
      renderReminder(
        { ...row, payload: { ...(row.payload as object), next: null } },
        "UTC",
        "",
        site,
      ).text,
    ).toContain("/dashboard/queue?lane=" + lane);
  });
  test("foreign and stale buttons cannot advance a lane", async () => {
    await sendInitial();
    const msg = (await current()).telegram_message_id!;
    await press("started", msg, undefined, chat + 1);
    await press("started", msg + 10000);
    await admin.from("queue_items").update({ position: 3 }).eq("id", first).throwOnError();
    await refresh();
    await press("started", msg);
    expect(calls.at(-1)?.payload.text).toContain("no longer available");
    const head = await owner.client
      .from("queue_items")
      .select("id,status")
      .eq("id", first)
      .single()
      .throwOnError();
    expect(head.data.status).toBe("queued");
    await admin.from("queue_items").update({ position: 1 }).eq("id", first).throwOnError();
    await refresh();
  });
  test("snooze survives redelivery, caps at three and deduplicates callbacks", async () => {
    await sendInitial();
    for (let i = 1; i <= 3; i++) {
      const msg = (await current()).telegram_message_id!;
      await press("snooze", msg, "s" + i);
      await press("snooze", msg, "s" + i);
      expect(await current()).toMatchObject({ status: "snoozed", snooze_count: i });
      await admin
        .from("reminders")
        .update({ send_at: "2000-01-01" })
        .eq("id", reminder)
        .throwOnError();
      await deliver(admin, bot.api, site, (await claim())!);
    }
    await press("snooze", (await current()).telegram_message_id!);
    expect(await current()).toMatchObject({ status: "sent", snooze_count: 3 });
  });
  test("skip moves the head once; Started advances a confirmed job once", async () => {
    await sendInitial();
    const msg = (await current()).telegram_message_id!;
    failEdit = true;
    await expect(press("skip", msg)).rejects.toThrow();
    failEdit = false;
    const receipt = (
      await admin
        .from("telegram_callbacks")
        .select("edited,result")
        .eq("chat_id", chat)
        .eq("message_id", msg)
        .single()
        .throwOnError()
    ).data;
    expect(receipt.edited).toBe(false);
    await editReceipt(admin, bot.api, chat, msg, receipt.result);
    await press("skip", msg);
    const { data: queue } = await owner.client
      .from("queue_items")
      .select("id")
      .eq("lane_id", lane)
      .order("position")
      .throwOnError();
    expect(queue.map((q) => q.id)).toEqual([second, first]);
    // A later confirmed occurrence delivers a new free message for the new head.
    const finish = new Date(Math.floor(Date.now() / 1000) * 1000 - 5000).toISOString();
    await admin.from("lanes").update({ finish_at: finish }).eq("id", lane).throwOnError();
    await regenerateReminders(owner.client, { laneId: lane }, Date.parse(finish) / 1000);
    const free = (await claim())!;
    reminder = free.id;
    await deliver(admin, bot.api, site, free);
    const id = (await current()).telegram_message_id!;
    await press("started", id);
    await press("started", id);
    expect(
      (
        await owner.client
          .from("queue_items")
          .select("status")
          .eq("id", second)
          .single()
          .throwOnError()
      ).data.status,
    ).toBe("started");
    const l = (
      await owner.client
        .from("lanes")
        .select("finish_at,reminders_dirty")
        .eq("id", lane)
        .single()
        .throwOnError()
    ).data;
    expect(Date.parse(l.finish_at!)).toBeGreaterThan(Date.now());
    expect(l.reminders_dirty).toBe(false);
  });
});
