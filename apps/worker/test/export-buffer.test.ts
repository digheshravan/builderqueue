import { afterEach, expect, test, vi } from "vitest";
import { MAX_EXPORT_BYTES } from "@builderqueue/core";
import { fixtureText } from "../../../packages/db/test/fixture";
import { createExportBuffer, EXPORT_TIMEOUT_MS } from "../src/export-buffer";

const chunks = fixtureText.match(/[\s\S]{1,4096}/g)!;
afterEach(() => vi.useRealTimers());

test.each([{ order: [0, 1, 2] }, { order: [0, 2, 1] }])(
  "reassembles the fixture in message ID order with arrival %j",
  ({ order }) => {
    const buffer = createExportBuffer();
    let result;
    for (const index of order)
      result = buffer.append(1, 10 + index, chunks[index]!, () => {
        throw Error("unexpected timeout");
      });
    expect(result).toEqual({ status: "complete", text: fixtureText, firstMessageId: 10 });
    expect(buffer.isActive(1)).toBe(false);
  },
);

test("a missing chunk expires after 20 seconds of inactivity", () => {
  vi.useFakeTimers();
  const expired = vi.fn();
  const buffer = createExportBuffer();
  buffer.append(1, 1, chunks[0]!, expired);
  vi.advanceTimersByTime(15000);
  buffer.append(1, 3, chunks[2]!, expired);
  vi.advanceTimersByTime(EXPORT_TIMEOUT_MS - 1);
  expect(expired).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(expired).toHaveBeenCalledOnce();
  expect(buffer.isActive(1)).toBe(false);
});

test("buffers are isolated by chat and capped by UTF-8 bytes", () => {
  const buffer = createExportBuffer();
  const ignore = () => {};
  expect(buffer.append(1, 1, '{"a":"', ignore).status).toBe("waiting");
  expect(buffer.append(2, 2, chunks[1]!, ignore).status).toBe("ignored");
  expect(buffer.append(1, 3, "🙂".repeat(MAX_EXPORT_BYTES / 4), ignore).status).toBe("too_large");
  expect(buffer.isActive(1)).toBe(false);
});
