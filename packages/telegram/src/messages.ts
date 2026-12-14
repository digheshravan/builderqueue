import {
  formatCompact,
  formatDuration,
  formatLocal,
  staticData,
  reminderPayloadSchema,
} from "@builderqueue/core";
import type { Database } from "@builderqueue/db";
import { InlineKeyboard } from "grammy";

export type Reminder = Database["public"]["Tables"]["reminders"]["Row"];
export function itemName(id: number) {
  const item = staticData.nameOf(id);
  if (!item.known) console.warn("[worker] unknown game item", id);
  return item.name;
}
/** "Main (#TAG)", or just "#TAG" when the account has no name of its own (imports name it by tag). */
export function accountLabel(nickname: string, tag: string) {
  return nickname === tag ? tag : `${nickname} (${tag})`;
}
export function laneName(kind: string, slot: number, item: number | null) {
  switch (kind) {
    case "builder":
      return `Builder ${slot}`;
    case "goblin":
      return "Builder 7";
    case "bb_builder":
      return `Builder Base ${slot}`;
    case "bb_lab":
      return "Star Laboratory";
    case "lab":
      return "Laboratory";
    case "pet":
      return "Pet House";
    case "helper":
      return item === null ? "Helper" : itemName(item);
    default:
      throw Error("Unknown lane kind");
  }
}

/** "Hero Hall L13", or null when the export didn't say what was upgrading. */
export function finishedUpgrade(itemId: number | null, fromLevel: number | null) {
  if (itemId === null) return null;
  return fromLevel === null ? itemName(itemId) : `${itemName(itemId)} L${fromLevel + 1}`;
}

/** Quiet hours held the message back by more than a minute. */
function heldBack(finishAt: number, readyMessageAt: number) {
  return readyMessageAt - finishAt > 60;
}

/** Telegram rejects link buttons to localhost or bare IPs, which would fail the whole message. */
export function telegramCanLink(url: URL) {
  const host = url.hostname;
  return (
    url.protocol === "https:" &&
    host !== "localhost" &&
    !host.endsWith(".localhost") &&
    !/^[\d.]+$/.test(host) &&
    !host.startsWith("[")
  );
}

export function renderReminder(r: Reminder, zone: string, prefix: string, site: string) {
  const p = reminderPayloadSchema.parse(r.payload);
  const lane = laneName(p.kind, p.slot, p.currentItemId);
  const finish = formatLocal(p.finishAt, zone);
  const open = new URL("/dashboard", site);
  open.searchParams.set("account", r.account_id);
  const pick = new URL("/dashboard/queue", site);
  pick.searchParams.set("lane", r.lane_id!);
  const next = p.next;
  const suggestion = next
    ? `${itemName(next.itemId)} L${next.targetLevel} (${formatDuration(next.durationSec)}, ${formatCompact(next.cost)} ${next.resource})`
    : null;
  const details = suggestion
    ? `Next up: ${suggestion}`
    : `Nothing queued for ${lane}. Pick one: ${pick}`;
  const keyboard = new InlineKeyboard();
  let text: string;
  switch (r.type) {
    case "free": {
      const done =
        p.kind === "helper" ? null : finishedUpgrade(p.currentItemId, p.currentFromLevel);
      const when = heldBack(p.finishAt, p.readyMessageAt)
        ? ` finished at ${formatLocal(p.finishAt, zone)}, during your quiet hours`
        : " is done";
      text = `${lane} is free${done ? ` — ${done}${when}.` : " now."}\n${suggestion ? "Start: " + suggestion : details}`;
      if (next) keyboard.text("✅ Started", `started:${r.id}`);
      if (r.snooze_count < 3) keyboard.text("⏰ Snooze 1h", `snooze:${r.id}`);
      if (next) keyboard.text("⏭ Skip", `skip:${r.id}`);
      keyboard.row();
      break;
    }
    case "warn":
      text = `${lane} frees ${finish}.\n${details}`;
      if (p.loot === null) {
        text += "\nLoot not set. Update with /loot or on the site";
      } else {
        const loot = p.loot;
        text += `\nForecast ${formatCompact(loot.projected)} ${loot.resource.replaceAll("_", " ")} · `;
        text += loot.status === "green" ? "enough loot" : `short ${formatCompact(loot.shortfall)}`;
        if (loot.neededRatePerDay) text += ` · farm ~${formatCompact(loot.neededRatePerDay)}/day`;
        if (loot.exceedsCapacity) text += " · exceeds storage capacity";
      }
      break;
    case "helper":
      text = `${lane} is ready. Assign it to your longest job.`;
      break;
    case "sleep_heads_up":
      text = `Heads-up: ${lane} ${p.kind === "helper" ? "will be ready" : "frees"} at ${finish} while you sleep.\n${p.kind === "helper" ? "" : details + "\n"}I'll remind you at ${formatLocal(p.readyMessageAt, zone)}.`;
      break;
    default:
      throw Error("Unknown reminder type");
  }
  if (telegramCanLink(open)) keyboard.url("Open site", open.href);
  else text += `\nOpen: ${open.href}`;
  return { text: prefix + text, keyboard };
}
