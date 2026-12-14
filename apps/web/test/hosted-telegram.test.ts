import { describe, expect, test } from "vitest";
import type { BotFullInfo } from "grammy/types";
import { createBot } from "@builderqueue/telegram";
import { telegramWebhookHandler } from "../src/lib/telegram-webhook";
import { config } from "../src/proxy";
import { bearerToken, secretMatches } from "../src/lib/shared-secret";

const secret = "a".repeat(64);

describe("shared secrets for the Telegram and reminder routes", () => {
  test("accepts only the exact configured secret", () => {
    expect(secretMatches(secret, secret)).toBe(true);
    expect(secretMatches(`${secret}x`, secret)).toBe(false);
    expect(secretMatches("b".repeat(64), secret)).toBe(false);
  });

  test("an unset, empty or short configured secret never matches", () => {
    expect(secretMatches("", "")).toBe(false);
    expect(secretMatches(undefined, undefined)).toBe(false);
    expect(secretMatches("anything", undefined)).toBe(false);
    expect(secretMatches("short", "short")).toBe(false);
    expect(secretMatches(null, secret)).toBe(false);
  });

  test("reads only well-formed bearer headers", () => {
    expect(bearerToken(`Bearer ${secret}`)).toBe(secret);
    expect(bearerToken(`bearer ${secret}`)).toBeNull();
    expect(bearerToken(`Bearer ${secret} extra`)).toBeNull();
    expect(bearerToken(secret)).toBeNull();
    expect(bearerToken(null)).toBeNull();
  });
});

describe("proxy matcher", () => {
  const matcher = new RegExp(`^${config.matcher[0]}$`);

  test("skips the secret-protected routes so they aren't redirected to login", () => {
    expect(matcher.test("/api/telegram/webhook")).toBe(false);
    expect(matcher.test("/api/reminders/tick")).toBe(false);
    expect(matcher.test("/_vercel/insights/script.js")).toBe(false);
    expect(matcher.test("/_vercel/insights/view")).toBe(false);
  });

  test("still guards pages and the signed-in API", () => {
    expect(matcher.test("/dashboard")).toBe(true);
    expect(matcher.test("/api/coc/players/ABC")).toBe(true);
    expect(matcher.test("/api/telegramx")).toBe(true);
  });
});

describe("Telegram webhook handler", () => {
  function setup() {
    const calls: string[] = [];
    // The import-button handler answers without touching the database, so no client is needed.
    const bot = createBot("123:fake", {} as never, "https://builderqueue.example");
    bot.botInfo = {
      id: 123,
      is_bot: true,
      first_name: "BuilderQueue",
      username: "BuilderQueueBot",
    } as BotFullInfo;
    bot.api.config.use(async (_prev, method) => {
      calls.push(method);
      return { ok: true, result: true } as never;
    });
    return { calls, handle: telegramWebhookHandler(bot, secret) };
  }
  const update = {
    update_id: 1,
    callback_query: {
      id: "cb1",
      chat_instance: "x",
      data: "imp-old",
      from: { id: 42, is_bot: false, first_name: "A" },
      message: { message_id: 7, date: 0, chat: { id: 42, type: "private", first_name: "A" } },
    },
  };
  const post = (header?: string) =>
    new Request("https://builderqueue.example/api/telegram/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(header ? { "x-telegram-bot-api-secret-token": header } : {}),
      },
      body: JSON.stringify(update),
    });

  test("handles an update that carries the right secret", async () => {
    const { calls, handle } = setup();
    const response = await handle(post(secret));
    expect(response.status).toBe(200);
    expect(calls).toEqual(["answerCallbackQuery"]);
  });

  test("rejects a missing or wrong secret without running the bot", async () => {
    const { calls, handle } = setup();
    expect((await handle(post())).status).toBe(401);
    expect((await handle(post("b".repeat(64)))).status).toBe(401);
    expect(calls).toEqual([]);
  });
});
