import { MAX_EXPORT_BYTES } from "@builderqueue/core";

export const EXPORT_TIMEOUT_MS = 20_000;

type ActiveExport = {
  chunks: Map<number, string>;
  interleaved: Set<number>;
  bytes: number;
  timer: ReturnType<typeof setTimeout>;
};
type BufferResult =
  | { status: "ignored" | "waiting" | "too_large" }
  | { status: "complete"; text: string; firstMessageId: number };

export function createExportBuffer() {
  const active = new Map<number, ActiveExport>();
  function clear(chat: number) {
    const buffer = active.get(chat);
    if (buffer) clearTimeout(buffer.timer);
    active.delete(chat);
  }

  return {
    isActive(chat: number) {
      return active.has(chat);
    },
    noteInterleaved(chat: number, messageId: number) {
      active.get(chat)?.interleaved.add(messageId);
    },
    append(chat: number, messageId: number, raw: string, onTimeout: () => void): BufferResult {
      const existing = active.get(chat);
      if (!existing && !raw.trimStart().startsWith("{")) return { status: "ignored" };
      if (existing?.chunks.has(messageId)) return { status: "waiting" };
      const bytes = (existing?.bytes ?? 0) + Buffer.byteLength(raw, "utf8");
      clear(chat);
      if (bytes > MAX_EXPORT_BYTES) return { status: "too_large" };

      const chunks = existing?.chunks ?? new Map<number, string>();
      chunks.set(messageId, raw);
      const ids = [...chunks.keys()].sort((a, b) => a - b);
      const interleaved = existing?.interleaved ?? new Set<number>();
      const observed = [...new Set([...ids, ...interleaved])]
        .filter((id) => id >= ids[0]! && id <= ids.at(-1)!)
        .sort((a, b) => a - b);
      const hasGap = observed.some((id, index) => index > 0 && id !== observed[index - 1]! + 1);
      const text = ids.map((id) => chunks.get(id)!).join("");
      try {
        JSON.parse(text);
        if (hasGap) throw new Error("Missing export chunk");
      } catch {
        const timer = setTimeout(() => {
          active.delete(chat);
          onTimeout();
        }, EXPORT_TIMEOUT_MS);
        timer.unref?.();
        active.set(chat, { chunks, interleaved, bytes, timer });
        return { status: "waiting" };
      }
      return { status: "complete", text, firstMessageId: ids[0]! };
    },
  };
}
