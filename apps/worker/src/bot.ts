import { formatLocal, parseLootAmount } from "@builderqueue/core";
import { refreshAfterSave, saveLoot } from "@builderqueue/db";
import { Bot, type Context } from "grammy";
import { editReceipt, type Client } from "./scheduler";
import { registerTelegramImports } from "./telegram-imports";
import { laneName } from "./messages";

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
  registerTelegramImports(bot, client, token, site);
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
          .select("nickname,tag,lanes(kind,slot,current_item_id,finish_at)")
          .eq("user_id", p.user_id)
          .order("id")
          .range(offset, offset + 99)
          .throwOnError();
        for (const account of data) {
          lines.push(`${account.nickname} (${account.tag})`);
          if (command === "/list")
            for (const l of account.lanes.sort(
              (a, b) => a.kind.localeCompare(b.kind) || a.slot - b.slot,
            )) {
              const finish = l.finish_at ? Date.parse(l.finish_at) : 0;
              lines.push(
                `${laneName(l.kind, l.slot, l.current_item_id)} · ${finish > Date.now() ? formatLocal(finish / 1000, p.timezone) : "ready"}`,
              );
            }
        }
        if (data.length < 100) break;
      }
      await replyLines(ctx, lines);
      return;
    }
    await ctx.reply(
      "/list — lanes and timers\n/next — next five reminders\n/accounts — linked game accounts\n/quiet — pause or resume alerts\n/loot — update loot balances\n/help — commands",
    );
  });
  return bot;
}
