import { parseExport, staticData, type ParseResult } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { summarizeImport, toImportRows, type ImportSummary } from "./importRows";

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
    .select("builder_count")
    .eq("tag", parsed.value.tag)
    .maybeSingle();
  if (selErr) return { ok: false, error: { code: "db_error", message: selErr.message } };

  const rows = toImportRows(parsed.value, staticData, {
    builderCount: existing?.builder_count ?? undefined,
  });

  const { data, error } = await client.rpc("apply_import", {
    p_tag: rows.tag,
    p_th_level: rows.thLevel ?? 0,
    p_builder_count: rows.builderCount,
    p_exported_at: rows.exportedAt,
    p_raw: JSON.parse(input),
    p_lanes:
      rows.lanes as unknown as Database["public"]["Functions"]["apply_import"]["Args"]["p_lanes"],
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
