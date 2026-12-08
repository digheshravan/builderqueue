import { formatLocal, MAX_EXPORT_BYTES, staticData, type ImportDiff } from "@builderqueue/core";
import { createImportService, type ImportResult, type Json } from "@builderqueue/db";
import { GrammyError, InlineKeyboard, type Api, type Bot, type Context } from "grammy";
import { createExportBuffer } from "./export-buffer";
import type { Client } from "./scheduler";

export const importLinkHint = "Link Telegram from Settings on the BuilderQueue website.";
export const importFallback =
  "Couldn't read that export. Try sending it as a .txt file.\nOn Android, paste the export into a text editor, save it as village.txt, then tap the paperclip → File in Telegram and select it.";
type Receipt = {
  accountId: string;
  nickname: string;
  timezone: string;
  nextFree: number | null;
  snapshotId: string | null;
  diff: ImportDiff;
};

export async function downloadVillageDocument(filePath: string, token: string, request = fetch) {
  const url =
    "https://api.telegram.org/file/bot" +
    token +
    "/" +
    filePath.split("/").map(encodeURIComponent).join("/");
  const response = await request(url, { signal: AbortSignal.timeout(15000) });
  if (
    !response.ok ||
    !response.body ||
    Number(response.headers.get("content-length")) > MAX_EXPORT_BYTES
  )
    throw new Error("Export download failed");
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let total = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_EXPORT_BYTES) throw new Error("Export too large");
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

async function linked(client: Client, chat: number) {
  const { data } = await client
    .from("profiles")
    .select("user_id,timezone")
    .eq("telegram_chat_id", chat)
    .maybeSingle()
    .throwOnError();
  return data;
}
type Owner = NonNullable<Awaited<ReturnType<typeof linked>>>;

function receiptText(result: Receipt, details = false) {
  const { diff } = result;
  const counts = [
    [diff.completed.length, "completed"],
    [diff.started.length, "started"],
    [diff.boosted.length, "boosted"],
  ].flatMap(([count, label]) => (count ? [`${count} ${label}`] : []));
  const next =
    result.nextFree === null
      ? "No home builder in this export."
      : `Next builder free: ${formatLocal(result.nextFree, result.timezone)}.`;
  const unplanned = diff.newUnplanned.length;
  let text = `[${result.nickname}] ${counts.length ? counts.join(", ") + ". " : "Village updated. "}${next}`;
  if (unplanned)
    text += `\n${unplanned} new upgrade${unplanned === 1 ? " wasn't" : "s weren't"} in your queue.`;
  if (!details) return text;
  for (const [label, items] of Object.entries(diff)) {
    if (items.length === 0) continue;
    const title = label === "newUnplanned" ? "Unplanned" : label[0]!.toUpperCase() + label.slice(1);
    text += "\n\n" + title;
    for (const item of items) {
      const name = staticData.nameOf(item.itemId);
      if (!name.known) console.warn("[telegram import] unknown game item", item.itemId);
      const line = "\n• " + name.name + (item.level === null ? "" : ` L${item.level}`);
      if (text.length + line.length > 3920) return text + "\n… Open the site to see your village.";
      text += line;
    }
  }
  return text;
}

function keyboard(id: string, result: Receipt, site: string, undo: boolean) {
  const url = new URL("/dashboard", site);
  url.searchParams.set("account", result.accountId);
  const keys = new InlineKeyboard().text("Details", `imp-details:${id}`);
  if (undo && result.snapshotId) keys.text("Undo", `imp-undo:${id}`);
  return keys.url("Open site", url.href);
}

export function registerTelegramImports(bot: Bot, client: Client, token: string, site: string) {
  const runImport = createImportService(client);

  async function sendResult(ctx: Context, owner: Owner, result: ImportResult, raw: string) {
    const chat = ctx.chat!.id;
    if (!result.ok) {
      const error = result.error;
      if (error.code === "confirm_account") {
        const { data: row } = await client
          .from("telegram_import_messages")
          .insert({
            user_id: owner.user_id,
            chat_id: chat,
            raw_text: raw,
          })
          .select("id")
          .single()
          .throwOnError();
        const message = await ctx.reply(
          `New village ${error.tag}${error.thLevel === null ? "" : ` (TH${error.thLevel})`}. Add it?`,
          {
            reply_markup: new InlineKeyboard()
              .text("Add account", `imp-add:${row.id}`)
              .text("Cancel", `imp-cancel:${row.id}`),
          },
        );
        await client
          .from("telegram_import_messages")
          .update({ message_id: message.message_id })
          .eq("id", row.id)
          .throwOnError();
      } else if (error.code === "older_export" && error.savedAt !== undefined) {
        await ctx.reply(
          `This export is older than your last one (${formatLocal(error.savedAt, owner.timezone)}). Nothing changed.`,
        );
      } else {
        await ctx.reply(error.code === "import_busy" ? error.message : importFallback);
      }
      return;
    }
    if (result.replay) {
      await ctx.reply("Already up to date.");
      return;
    }
    const receipt: Receipt = {
      accountId: result.accountId,
      nickname: result.account.nickname,
      timezone: owner.timezone,
      nextFree: result.nextFree,
      snapshotId: result.snapshotId,
      diff: result.diff ?? { completed: [], started: [], boosted: [], newUnplanned: [] },
    };
    const { data: row } = await client
      .from("telegram_import_messages")
      .insert({
        user_id: owner.user_id,
        chat_id: chat,
        result: receipt as unknown as Json,
      })
      .select("id")
      .single()
      .throwOnError();
    const message = await ctx.reply(receiptText(receipt), {
      reply_markup: keyboard(row.id, receipt, site, true),
    });
    await client
      .from("telegram_import_messages")
      .update({ message_id: message.message_id })
      .eq("id", row.id)
      .throwOnError();
  }

  async function reserve(ctx: Context, owner: Owner, messageId: number) {
    const { data } = await client
      .rpc("reserve_telegram_import", {
        p_user: owner.user_id,
        p_chat: ctx.chat!.id,
        p_message: messageId,
      })
      .throwOnError();
    if (data === "limit") await ctx.reply("Import limit reached. Try again in an hour.");
    if (data === "unlinked") await ctx.reply(importLinkHint);
    return data === "accepted";
  }

  const buffer = createExportBuffer();
  bot.on("message:text", async (ctx, next) => {
    const chat = ctx.chat.id;
    const message = ctx.message;
    const text = message.text;
    if (
      message.entities?.some((entity) => entity.offset === 0 && entity.type === "bot_command") ||
      /^\/(start|help|accounts|next|list|loot|quiet)(?:@\w+)?(?:\s|$)/.test(text) ||
      (!buffer.isActive(chat) && !text.trimStart().startsWith("{"))
    ) {
      buffer.noteInterleaved(chat, message.message_id);
      if (buffer.isActive(chat)) {
        ctx.api.config.use(async (previous, method, payload, signal) => {
          const response = await previous(method, payload, signal);
          if (
            method === "sendMessage" &&
            response.ok &&
            response.result &&
            typeof response.result === "object" &&
            "message_id" in response.result &&
            typeof response.result.message_id === "number"
          )
            buffer.noteInterleaved(chat, response.result.message_id);
          return response;
        });
      }
      await next();
      return;
    }
    const owner = await linked(client, chat);
    if (!owner) {
      await ctx.reply(importLinkHint);
      return;
    }
    const state = buffer.append(chat, message.message_id, text, () => {
      void linked(client, chat)
        .then((current) => {
          if (current?.user_id === owner.user_id) return ctx.api.sendMessage(chat, importFallback);
        })
        .catch(() => console.warn("[telegram import] timeout reply failed"));
    });
    if (state.status === "too_large") {
      await ctx.reply("Export is larger than 1 MB. Send a smaller .txt or .json file.");
      return;
    }
    if (state.status !== "complete" || !(await reserve(ctx, owner, state.firstMessageId))) return;
    await sendResult(
      ctx,
      owner,
      await runImport(owner.user_id, state.text, { kind: "telegram", chatId: chat }),
      state.text,
    );
  });

  bot.on("message:document", async (ctx) => {
    const chat = ctx.chat.id;
    const owner = await linked(client, chat);
    if (!owner) {
      await ctx.reply(importLinkHint);
      return;
    }
    const doc = ctx.message.document;
    if (!/\.(txt|json)$/i.test(doc.file_name ?? "") || (doc.file_size ?? 0) > MAX_EXPORT_BYTES) {
      await ctx.reply("Send a .txt or .json file up to 1 MB.");
      return;
    }
    if (!(await reserve(ctx, owner, ctx.message.message_id))) return;
    let raw: string;
    try {
      const file = await ctx.getFile();
      if (!file.file_path || (file.file_size ?? 0) > MAX_EXPORT_BYTES)
        throw new Error("File unavailable");
      raw = await downloadVillageDocument(file.file_path, token);
    } catch {
      await ctx.reply(importFallback);
      return;
    }
    await sendResult(
      ctx,
      owner,
      await runImport(owner.user_id, raw, { kind: "telegram", chatId: chat }),
      raw,
    );
  });

  bot.callbackQuery(/^imp-(add|cancel|details|undo):([0-9a-f-]{36})$/, async (ctx) => {
    const chat = ctx.chat?.id;
    const message = ctx.callbackQuery.message?.message_id;
    const [, action, id] = ctx.match;
    if (!chat || !message || !id) return;
    const owner = await linked(client, chat);
    if (!owner) {
      await ctx.answerCallbackQuery({ text: importLinkHint });
      return;
    }
    const { data: row } = await client
      .from("telegram_import_messages")
      .select("*")
      .eq("id", id)
      .eq("user_id", owner.user_id)
      .eq("chat_id", chat)
      .eq("message_id", message)
      .maybeSingle()
      .throwOnError();
    const unavailable = () =>
      ctx.answerCallbackQuery({ text: "This button is no longer available." });
    if (!row) {
      await unavailable();
      return;
    }
    const expired = Date.parse(row.expires_at) <= Date.now();
    if ((action === "add" || action === "cancel") && row.raw_text && !expired) {
      const { data: stage } = await client
        .from("telegram_import_messages")
        .delete()
        .eq("id", row.id)
        .gt("expires_at", new Date().toISOString())
        .select("id")
        .maybeSingle()
        .throwOnError();
      if (!stage) {
        await unavailable();
        return;
      }
      await ctx.answerCallbackQuery();
      await ctx.editMessageText(action === "add" ? "Adding village…" : "Import cancelled.");
      if (action === "add") {
        const result = await runImport(owner.user_id, row.raw_text, {
          kind: "telegram",
          chatId: chat,
          confirmed: true,
        });
        await sendResult(ctx, owner, result, row.raw_text);
      }
      return;
    }
    const result = row.result as Receipt | null;
    if (!result) {
      await unavailable();
      return;
    }
    if (action === "details") {
      await ctx.answerCallbackQuery();
      await ctx.editMessageText(receiptText(result, true), {
        reply_markup: keyboard(row.id, result, site, !expired),
      });
    } else if (action === "undo" && !expired && result.snapshotId) {
      const { data: restored } = await client
        .rpc("undo_village_import", {
          p_user: owner.user_id,
          p_chat: chat,
          p_snapshot: result.snapshotId,
        })
        .throwOnError();
      await ctx.answerCallbackQuery({
        text: restored ? "Import undone." : "Undo unavailable because the village changed.",
      });
      if (restored) {
        await client.from("telegram_import_messages").delete().eq("id", row.id).throwOnError();
        await ctx.editMessageText(`[${result.nickname}] Import undone.`);
      }
    } else await unavailable();
  });
}

export async function expireTelegramImports(client: Client, api: Api, site: string) {
  const now = new Date().toISOString();
  await client.from("import_undo").delete().lte("expires_at", now).throwOnError();
  await client
    .from("telegram_import_attempts")
    .delete()
    .lt("attempted_at", new Date(Date.now() - 3600000).toISOString())
    .throwOnError();
  const { data: expired } = await client
    .from("telegram_import_messages")
    .select("id,chat_id,message_id,result")
    .lte("expires_at", now)
    .eq("expired_edit", false)
    .order("expires_at")
    .limit(100)
    .throwOnError();
  for (const row of expired) {
    await client
      .from("telegram_import_messages")
      .update({ raw_text: null })
      .eq("id", row.id)
      .throwOnError();
    const result = row.result as Receipt | null;
    if (row.message_id !== null) {
      try {
        await api.editMessageReplyMarkup(row.chat_id, row.message_id, {
          reply_markup: result ? keyboard(row.id, result, site, false) : { inline_keyboard: [] },
        });
      } catch (error) {
        if (!(
          error instanceof GrammyError &&
          (error.error_code === 400 || error.error_code === 403)
        ))
          continue;
      }
    }
    await client
      .from("telegram_import_messages")
      .update({ expired_edit: true })
      .eq("id", row.id)
      .throwOnError();
  }
}
