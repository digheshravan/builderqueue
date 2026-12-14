import { formatLocal, parseLootAmount, visibleLanes, type LaneKind } from "@builderqueue/core";
import { refreshAfterSave, saveLoot } from "@builderqueue/db";
import { Bot, type Context } from "grammy";
import { editReceipt, type Client } from "./scheduler";
import { accountLabel, laneName, renderReminder, type Reminder } from "./messages";

async function replyLines(ctx: Context, lines: string[]) {
  let chunk = "";
  for (const line of lines) {
    if (chunk.length + line.length + 1 > 4000) {
      await ctx.reply(chunk);
      chunk = "";
    }
    chunk += (chunk ? "\n" : "") + line;
  }
  await ctx.reply(chunk || "No accounts yet. Import an export on the website.");
}

export function createBot(token: string, client: Client, site = "https://builderqueue.example") {
  const bot = new Bot(token, { client: { timeoutSeconds: 40 } });
  bot.use(async (ctx, next) => {
    if (ctx.chat?.type === "private" && ctx.chat.id === ctx.from?.id) await next();
  });
  const linkHint = "Link Telegram from Settings on the BuilderQueue website.";
  // Imports happen on the website only; point exports and files sent here to it.
  const importHint = `Imports happen on the website. Paste your export here: ${new URL("/import", site).href}`;
  bot.on("message:document", (ctx) => ctx.reply(importHint));
  bot.on("message:text", async (ctx, next) => {
    const text = ctx.message.text.trimStart();
    if (text.startsWith("{")) await ctx.reply(importHint);
    // Telegram splits a long paste; stay quiet for the later pieces instead of replying with help.
    else if (text.length > 1000 && !text.startsWith("/")) return;
    else await next();
  });
  // Buttons on import receipts sent before this change.
  bot.callbackQuery(/^imp-/, (ctx) =>
    ctx.answerCallbackQuery({ text: "Telegram import was removed. Use the website." }),
  );
  bot.command("start", async (ctx) => {
    const code = ctx.match.trim();
    if (/^[a-f0-9]{32}$/.test(code)) {
      const { data } = await client
        .rpc("consume_telegram_link", { p_token: code, p_chat: ctx.chat.id })
        .throwOnError();
      await ctx.reply(
        data ? "Connected." : "Link expired or already used. Request a new link in Settings.",
      );
    } else {
      const { data } = await client
        .from("profiles")
        .select("user_id")
        .eq("telegram_chat_id", ctx.chat.id)
        .maybeSingle()
        .throwOnError();
      await ctx.reply(data ? "Connected. Use /help for commands." : linkHint);
    }
  });
  bot.callbackQuery(
    /^(started|snooze|skip):([0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/,
    async (ctx) => {
      const [, action, id] = ctx.match;
      const msg = ctx.callbackQuery.message;
      if (!msg) return;
      const { data } = await client
        .rpc("apply_telegram_button", {
          p_action: action!,
          p_reminder: id!,
          p_chat: msg.chat.id,
          p_message: msg.message_id,
          p_callback: ctx.callbackQuery.id,
        })
        .throwOnError();
      if (!data) {
        await ctx.answerCallbackQuery({ text: "This button is no longer available." });
        return;
      }
      try {
        await ctx.answerCallbackQuery({ text: "Saved." });
      } catch {
        /* Already answered or expired. */
      }
      const lane = (data as { lane: string }).lane;
      await refreshAfterSave(client, { laneId: lane });
      await editReceipt(client, ctx.api, msg.chat.id, msg.message_id, data);
    },
  );
  bot.on("message:text", async (ctx) => {
    const { data: p } = await client
      .from("profiles")
      .select("user_id,timezone")
      .eq("telegram_chat_id", ctx.chat.id)
      .maybeSingle()
      .throwOnError();
    if (!p) {
      await ctx.reply(linkHint);
      return;
    }
    const command = ctx.message.text.split(/[ @]/)[0];
    if (command === "/loot") {
      const args = ctx.message.text.trim().split(/\s+/).slice(1);
      const tag = args[0]?.startsWith("#") ? args.shift()!.toUpperCase() : undefined;
      const [gold, elixir, dark] = args.map(parseLootAmount);
      if (args.length !== 3 || gold == null || elixir == null || dark == null) {
        await ctx.reply("Use /loot 14.2M 9.1M 210k or /loot #TAG 14.2M 9.1M 210k.");
        return;
      }
      let accounts = client.from("accounts").select("id,tag").eq("user_id", p.user_id).order("tag");
      if (tag) accounts = accounts.eq("tag", tag);
      const { data } = await accounts.throwOnError();
      if (data.length !== 1) {
        await replyLines(
          ctx,
          data.length
            ? ["Choose an account with /loot #TAG …", ...data.map((a) => a.tag)]
            : ["No matching account. See /accounts."],
        );
        return;
      }
      const accountId = data[0]!.id;
      await saveLoot(client, { account_id: accountId, gold, elixir, dark });
      await ctx.reply(
        (await refreshAfterSave(client, { accountId })) ?? `Loot saved for ${data[0]!.tag}.`,
      );
      return;
    }
    if (command === "/test") {
      // A sample completion per village, built from its soonest running lane. No action buttons.
      const { data: accounts } = await client
        .from("accounts")
        .select("id,nickname,lanes(id,kind,slot,current_item_id,current_from_level,finish_at)")
        .eq("user_id", p.user_id)
        .order("created_at")
        .limit(10)
        .throwOnError();
      if (!accounts.length) {
        await ctx.reply("No villages yet. Import an export on the website.");
        return;
      }
      for (const account of accounts) {
        const lane = account.lanes
          .filter((l) => l.kind !== "helper" && l.finish_at)
          .sort((a, b) => Date.parse(a.finish_at!) - Date.parse(b.finish_at!))[0];
        if (!lane) {
          await ctx.reply(`[${account.nickname}] Test: nothing is upgrading in this village.`);
          continue;
        }
        const now = Math.floor(Date.now() / 1000);
        const sample = {
          id: "00000000-0000-0000-0000-000000000000",
          account_id: account.id,
          lane_id: lane.id,
          type: "free",
          snooze_count: 3,
          payload: {
            kind: lane.kind,
            slot: lane.slot,
            currentItemId: lane.current_item_id,
            currentFromLevel: lane.current_from_level,
            finishAt: now,
            readyMessageAt: now,
            next: null,
          },
        } as unknown as Reminder;
        const { text, keyboard } = renderReminder(
          sample,
          p.timezone,
          `[${account.nickname}] `,
          site,
        );
        await ctx.reply(`🔔 Test reminder\n${text}`, { reply_markup: keyboard });
      }
      return;
    }
    if (command === "/quiet") {
      const { data } = await client
        .rpc("toggle_telegram_quiet", { p_chat: ctx.chat.id })
        .throwOnError();
      await ctx.reply(data ? "Alerts paused." : "Alerts resumed.");
      return;
    }
    if (command === "/next") {
      const { data } = await client
        .from("reminders")
        .select(
          "type,send_at,accounts!inner(user_id,nickname),lanes!inner(kind,slot,current_item_id,reminders_dirty)",
        )
        .eq("accounts.user_id", p.user_id)
        .eq("lanes.reminders_dirty", false)
        .in("status", ["pending", "snoozed"])
        .order("send_at")
        .order("id")
        .limit(5)
        .throwOnError();
      await replyLines(
        ctx,
        data.length
          ? data.map(
              (r) =>
                `[${r.accounts.nickname}] ${laneName(r.lanes.kind, r.lanes.slot, r.lanes.current_item_id)} · ${r.type} · ${formatLocal(Date.parse(r.send_at) / 1000, p.timezone)}`,
            )
          : ["No upcoming reminders."],
      );
      return;
    }
    if (command === "/accounts" || command === "/list") {
      const lines: string[] = [];
      for (let offset = 0; ; offset += 100) {
        const { data } = await client
          .from("accounts")
          .select(
            "nickname,tag,builder_count,lanes(kind,slot,current_item_id,finish_at,queue_items(id))",
          )
          .eq("user_id", p.user_id)
          .order("id")
          .range(offset, offset + 99)
          .throwOnError();
        const now = Math.floor(Date.now() / 1000);
        for (const account of data) {
          lines.push(accountLabel(account.nickname, account.tag));
          if (command !== "/list") continue;
          // The same lanes the website shows: no spare builders past the builder count and no
          // idle event builder.
          const lanes = visibleLanes(
            account.lanes.map((l) => ({
              ...l,
              kind: l.kind as LaneKind,
              finishAt: l.finish_at ? Math.floor(Date.parse(l.finish_at) / 1000) : null,
              queue: l.queue_items,
            })),
            account.builder_count,
            now,
          ).sort((a, b) => a.kind.localeCompare(b.kind) || a.slot - b.slot);
          for (const l of lanes)
            lines.push(
              `${laneName(l.kind, l.slot, l.current_item_id)} · ${l.finishAt !== null && l.finishAt > now ? formatLocal(l.finishAt, p.timezone) : "ready"}`,
            );
        }
        if (data.length < 100) break;
      }
      await replyLines(ctx, lines);
      return;
    }
    await ctx.reply(
      "/list — lanes and timers\n/next — next five reminders\n/test — send a sample completion reminder\n/accounts — linked game accounts\n/quiet — pause or resume alerts\n/loot — update loot balances\n/help — commands\n\nTo import a village, paste your export on the website.",
    );
  });

  return bot;
}
