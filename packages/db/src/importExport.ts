import {
  findUnknownItems,
  forecast,
  parseExport,
  planReminders,
  reconcile,
  staticData,
  type ImportDiff,
  type LaneKind,
  type ReminderLane,
  type Resource,
  type UnknownItem,
} from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "./database.types";
import {
  summarizeImport,
  toImportRows,
  toIso,
  type ImportSummary,
  type LaneRow,
} from "./importRows";
import { loadLoot } from "./loot";
import { reminderRows } from "./reminders";

type Client = SupabaseClient<Database>;
type Source = { kind: "web" } | { kind: "telegram"; chatId: number; confirmed?: boolean };
type Reply = {
  outcome: "applied" | "replay" | "older" | "same_time" | "confirm" | "retry" | "busy";
  id?: string;
  nickname?: string;
  created?: boolean;
  snapshotId?: string;
  last_export_at?: string;
};

export type ImportResult =
  | {
      ok: true;
      accountId: string;
      account: { id: string; nickname: string };
      created: boolean;
      summary: ImportSummary;
      warnings: string[];
      diff?: ImportDiff;
      nextFree: number | null;
      snapshotId: string | null;
      replay: boolean;
      /** IDs missing from static data; the caller logs them with a service-role client. */
      unknownItems: UnknownItem[];
    }
  | {
      ok: false;
      error: {
        code: string;
        message: string;
        issues?: string[];
        savedAt?: number;
        tag?: string;
        thLevel?: number | null;
      };
    };

const failure = (message: string, code = "db_error"): ImportResult => ({
  ok: false,
  error: { code, message },
});
const empty: ImportDiff = { completed: [], started: [], boosted: [], newUnplanned: [] };

/** Bound to a request's database client. Telegram additionally binds the linked chat in SQL. */
export function createImportService(client: Client) {
  return async function importExport(
    userId: string,
    input: string,
    source: Source,
  ): Promise<ImportResult> {
    const parsed = parseExport(input);
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const village = parsed.value;
    const raw: Json = JSON.parse(input);
    const summary = summarizeImport(village, staticData);
    const now = Math.floor(Date.now() / 1000);

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: existing, error: readError } = await client
        .from("accounts")
        .select("id,builder_count,builder_count_manual,lanes(*,queue_items(*))")
        .eq("user_id", userId)
        .eq("tag", village.tag)
        .maybeSingle();
      if (readError) return failure("Couldn't read the saved account.");
      const [{ data: profile, error: profileError }, loot] = await Promise.all([
        client
          .from("profiles")
          .select("timezone,sleep_start,sleep_end,wake_buffer_min,warn_hours,warn_kinds")
          .eq("user_id", userId)
          .single(),
        existing ? loadLoot(client, existing.id) : null,
      ]);
      if (profileError || !profile) return failure("Couldn't read reminder settings.");

      const rows = toImportRows(village, staticData, {
        builderCount: existing?.builder_count,
        manualCount: existing?.builder_count_manual,
      });
      const previous = existing?.lanes ?? [];
      const slotLane = (l: LaneRow) => ({
        kind: l.kind,
        slot: l.slot,
        itemId: l.current_item_id,
        fromLevel: l.current_from_level,
        finishAt: l.finish_at ? Date.parse(l.finish_at) / 1000 : null,
        flags: l.flags,
        preserve: false,
      });
      const incoming = rows.lanes.map(slotLane);
      const old = previous.map((l) => {
        const lane = slotLane(l as LaneRow);
        if (l.confirmed_at && Date.parse(l.confirmed_at) > village.exportedAt * 1000) {
          const duplicate = incoming.findIndex(
            (j) =>
              j.kind === lane.kind && j.itemId === lane.itemId && j.fromLevel === lane.fromLevel,
          );
          if (duplicate >= 0) incoming.splice(duplicate, 1);
          incoming.push({ ...lane, preserve: true });
        }
        const head = l.queue_items
          .filter((q) => q.status === "queued")
          .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))[0];
        return {
          ...lane,
          head: head && { id: head.id, itemId: head.item_id, targetLevel: head.target_level },
        };
      });
      const change = reconcile(old, incoming, (kind, slot) => ({
        kind,
        slot,
        itemId: null,
        fromLevel: null,
        finishAt: null,
        flags: {},
        preserve: false,
      }));
      const lanes: ReminderLane[] = change.lanes.map((l) => ({
        kind: l.kind,
        slot: l.slot,
        currentItemId: l.itemId,
        currentFromLevel: l.fromLevel,
        finishAt: l.finishAt,
        queue: (previous.find((p) => p.kind === l.kind && p.slot === l.slot)?.queue_items ?? [])
          .filter((q) => q.status === "queued" && !change.started.includes(q.id))
          .sort((a, b) => a.position - b.position || a.id.localeCompare(b.id))
          .map((q) => ({
            id: q.id,
            itemId: q.item_id,
            targetLevel: q.target_level,
            cost: q.cost,
            durationSec: q.duration_sec,
            resource: q.resource as Resource,
          })),
      }));
      const estimates = forecast(lanes, loot, now);
      const reminders = Object.fromEntries(
        lanes.map((l) => [
          `${l.kind}:${l.slot}`,
          reminderRows(
            planReminders(
              l,
              {
                sleep: {
                  start: profile.sleep_start,
                  end: profile.sleep_end,
                  timeZone: profile.timezone,
                },
                wakeBufferMin: profile.wake_buffer_min,
                warnHours: profile.warn_hours,
                warnKinds: profile.warn_kinds as LaneKind[],
              },
              now,
              loot ? { updatedAt: loot.updatedAt, estimates } : undefined,
            ),
          ),
        ]),
      );

      const { data, error } = await client.rpc("commit_village_import", {
        p_user: userId,
        p_chat: source.kind === "telegram" ? source.chatId : null!,
        p_source: source.kind,
        p_confirmed: source.kind === "telegram" && !!source.confirmed,
        p_tag: rows.tag,
        p_th: rows.thLevel ?? 0,
        p_count: rows.builderCount,
        p_at: rows.exportedAt,
        p_raw: raw,
        p_lanes: change.lanes.map((l) => ({
          kind: l.kind,
          slot: l.slot,
          current_item_id: l.itemId,
          current_from_level: l.fromLevel,
          finish_at: l.finishAt === null ? null : toIso(l.finishAt),
          flags: l.flags,
        })),
        p_revisions: Object.fromEntries(previous.map((l) => [l.id, l.reminder_revision])),
        p_started: change.started,
        p_reminders: reminders,
        p_settings: [
          profile.timezone,
          profile.sleep_start,
          profile.sleep_end,
          profile.wake_buffer_min,
          profile.warn_hours,
          profile.warn_kinds,
        ],
      });
      if (error?.code === "40P01" || error?.code === "40001") continue;
      if (error) return failure("Couldn't save the import. Please try again.");
      const row = data as Reply;
      if (row.outcome === "retry") continue;
      if (row.outcome === "busy")
        return failure("A reminder is being sent. Try the export again shortly.", "import_busy");
      if (row.outcome === "older")
        return {
          ok: false,
          error: {
            code: "older_export",
            message: "This export is older than the one already saved.",
            savedAt: Date.parse(row.last_export_at!) / 1000,
          },
        };
      if (row.outcome === "same_time")
        return failure("Get a newer export before importing changed data.", "same_export_time");
      if (row.outcome === "confirm")
        return {
          ok: false,
          error: {
            code: "confirm_account",
            message: "Confirm the new village.",
            tag: rows.tag,
            thLevel: rows.thLevel,
          },
        };
      if (!row.id || !row.nickname) return failure("Import returned no account.");
      const replay = row.outcome === "replay";
      const builderFinishes = lanes
        .filter((l) => l.kind === "builder")
        .map((l) => Math.max(now, l.finishAt ?? now));
      const warnings = [...rows.warnings];
      if (!replay && change.ambiguous)
        warnings.push(
          "Identical upgrades matched more than one candidate. Matches use lane order.",
        );
      return {
        ok: true,
        accountId: row.id,
        account: { id: row.id, nickname: row.nickname },
        created: !!row.created,
        summary,
        warnings,
        diff: row.created ? undefined : replay ? empty : change.diff,
        nextFree: builderFinishes.length ? Math.min(...builderFinishes) : null,
        snapshotId: row.snapshotId ?? null,
        replay,
        unknownItems: findUnknownItems(village, staticData),
      };
    }
    return failure("The account changed during import. Please try again.", "concurrent_import");
  };
}

/** Existing authenticated callers use the web contract. */
export async function importExport(client: Client, input: string): Promise<ImportResult> {
  const { data } = await client.auth.getUser();
  return data.user
    ? createImportService(client)(data.user.id, input, { kind: "web" })
    : failure("Sign in before importing.", "not_authenticated");
}
