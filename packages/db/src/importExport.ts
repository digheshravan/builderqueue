import { parseExport, staticData, type ParseResult } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import {
  keepLaneSlots,
  summarizeImport,
  toImportRows,
  type ImportSummary,
  type StoredLane,
} from "./importRows";

export type ImportResult =
  | { ok: true; accountId: string; created: boolean; summary: ImportSummary; warnings: string[] }
  | { ok: false; error: { code: string; message: string; issues?: string[] } };

/**
 * Validates and imports one export as the signed-in user. The client must carry the user's
 * session (RLS applies inside `apply_import`). Never pass a service-role client here.
 */
export async function importExport(
  client: SupabaseClient<Database>,
  input: string,
): Promise<ImportResult> {
  const parsed: ParseResult = parseExport(input);
  if (!parsed.ok) return { ok: false, error: parsed.error };

  const { data: existing, error: selErr } = await client
    .from("accounts")
    .select("id, builder_count, builder_count_manual")
    .eq("tag", parsed.value.tag)
    .maybeSingle();
  if (selErr) return { ok: false, error: { code: "db_error", message: selErr.message } };

  const rows = toImportRows(parsed.value, staticData, {
    builderCount: existing?.builder_count ?? undefined,
    manualCount: existing?.builder_count_manual ?? false,
  });

  let lanes = rows.lanes;
  if (existing) {
    const { data: previous, error: laneErr } = await client
      .from("lanes")
      .select("kind, slot, current_item_id, current_from_level, finish_at")
      .eq("account_id", existing.id);
    if (laneErr) return { ok: false, error: { code: "db_error", message: laneErr.message } };
    lanes = keepLaneSlots(previous as StoredLane[], rows.lanes);
  }

  const { data, error } = await client.rpc("apply_import", {
    p_tag: rows.tag,
    p_th_level: rows.thLevel ?? 0,
    p_builder_count: rows.builderCount,
    p_exported_at: rows.exportedAt,
    p_raw: JSON.parse(input),
    p_lanes: lanes as unknown as Database["public"]["Functions"]["apply_import"]["Args"]["p_lanes"],
  });
  if (error) return { ok: false, error: { code: "db_error", message: error.message } };
  const row = data?.[0];
  if (!row)
    return { ok: false, error: { code: "db_error", message: "Import returned no account." } };

  return {
    ok: true,
    accountId: row.account_id,
    created: row.created,
    summary: summarizeImport(parsed.value, staticData),
    warnings: rows.warnings,
  };
}
