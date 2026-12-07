import { reconcile, type ImportDiff, parseExport, staticData, type ParseResult } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import { refreshAfterSave } from "./reminders";
import type { Database, Json } from "./database.types";
import {
  toIso,
  summarizeImport,
  toImportRows,
  type ImportSummary,
  type LaneRow,
} from "./importRows";

export type ImportResult =
  | { ok: true; accountId: string; created: boolean; summary: ImportSummary; warnings: string[]; diff?: ImportDiff }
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

  const raw: Json = JSON.parse(input);
  const failure = (message:string,code="db_error"): ImportResult => ({ok:false,error:{code,message}});
  const empty = {completed:[],started:[],boosted:[],newUnplanned:[]};
  const summary = summarizeImport(parsed.value,staticData);
  for (let attempt=0; attempt<3; attempt++) {
    const {data: existing,error:readError} = await client.from("accounts")
      .select("id,builder_count,builder_count_manual,lanes(*,queue_items(*))")
      .eq("tag",parsed.value.tag).maybeSingle();
    if (readError) return failure(readError.message);
    const rows = toImportRows(parsed.value, staticData, {
      builderCount: existing?.builder_count, manualCount:existing?.builder_count_manual,
    });
    const previous = existing?.lanes ?? [];
    const slotLane = (l:LaneRow) => ({kind:l.kind,slot:l.slot,itemId:l.current_item_id,fromLevel:l.current_from_level,
      finishAt:l.finish_at ? Date.parse(l.finish_at)/1000 : null,flags:l.flags});
    const incoming = rows.lanes.map(slotLane);
    const old = previous.map(l => {
      const lane = slotLane(l as LaneRow);
      if (l.confirmed_at && Date.parse(l.confirmed_at)>parsed.value.exportedAt*1000) {
        const duplicate = incoming.findIndex(j => j.kind===lane.kind && j.itemId===lane.itemId && j.fromLevel===lane.fromLevel);
        if (duplicate>=0) incoming.splice(duplicate,1);
        incoming.push({...lane,preserve:true} as typeof lane);
      }
      const head=l.queue_items.filter(q=>q.status==="queued").sort((a,b)=>a.position-b.position || a.id.localeCompare(b.id))[0];
      return {...lane,head:head && {id:head.id,itemId:head.item_id,targetLevel:head.target_level}};
    });
    const change = reconcile(old,incoming,(kind,slot)=>({kind,slot,itemId:null,fromLevel:null,finishAt:null,flags:{}}));
    const {data,error} = await client.rpc("reconcile_import", {
      p_tag:rows.tag, p_th:rows.thLevel ?? 0, p_count:rows.builderCount, p_at:rows.exportedAt, p_raw:raw,
      p_lanes:change.lanes.map(l=>({kind:l.kind,slot:l.slot,current_item_id:l.itemId,current_from_level:l.fromLevel,
        finish_at:l.finishAt===null ? null : toIso(l.finishAt),flags:l.flags})),
      p_snapshot:Object.fromEntries(previous.map(l=>[l.id,l.reminder_revision])),
      p_started:change.started,
    });
    if (error?.code==="40P01" || error?.code==="40001") continue;
    if (error) return failure(error.message);
    const row=data?.[0];
    if (!row) return failure("Import returned no account.");
    if (row.outcome==="retry") continue;
    if (row.outcome==="older") return failure("This export is older than the one already saved.","older_export");
    if (row.outcome==="same_time") return failure("Get a newer export before importing changed data.","same_export_time");
    const warnings=[...rows.warnings];
    if (row.outcome==="applied") {
      if (change.ambiguous) warnings.push("Identical upgrades matched more than one candidate. Matches use lane order.");
      const warning=await refreshAfterSave(client,{accountId:row.account_id});
      if (warning) warnings.push(warning);
    }
    return {ok:true,accountId:row.account_id,created:row.created,summary,warnings,
      diff:row.created ? undefined : row.outcome==="replay" ? empty : change.diff};
  }
  return failure("The account changed during import. Please try again.", "concurrent_import");
}
