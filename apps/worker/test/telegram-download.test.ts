import { expect, test, vi } from "vitest";
import { MAX_EXPORT_BYTES } from "@builderqueue/core";
import { downloadVillageDocument } from "../src/telegram-imports";

test("document download preserves text across UTF-8 boundaries", async () => {
  const original = '  {"unicode":"🙂"}\n';
  const bytes = new TextEncoder().encode(original);
  const request = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(
      new ReadableStream({
        start(controller) {
          for (const byte of bytes) controller.enqueue(Uint8Array.of(byte));
          controller.close();
        },
      }),
    ),
  );
  expect(await downloadVillageDocument("documents/export.txt", "123:fake", request)).toBe(original);
  expect(request).toHaveBeenCalledOnce();
});
test("document download enforces the byte limit without a content length", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(
    new Response(
      new ReadableStream({
        start(controller) {
          controller.enqueue(new Uint8Array(MAX_EXPORT_BYTES));
          controller.enqueue(Uint8Array.of(32));
          controller.close();
        },
      }),
    ),
  );
  await expect(
    downloadVillageDocument("documents/export.txt", "123:fake", request),
  ).rejects.toThrow("too large");
});
