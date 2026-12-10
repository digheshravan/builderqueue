import type { UnknownItem } from "@builderqueue/core";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

/**
 * Logs IDs an import used that static data doesn't know (public.unknown_items). Needs a
 * service-role client: the table has RLS with no user policies. Stores only game IDs and the
 * export section, never user or account IDs. Each import counts once per (section, ID).
 */
export async function recordUnknownItems(
  admin: SupabaseClient<Database>,
  items: UnknownItem[],
): Promise<void> {
  if (items.length === 0) return;
  const { error } = await admin.rpc("record_unknown_items", {
    p_items: items.map((i) => ({ item_id: i.itemId, section: i.section })),
  });
  if (error) throw new Error(`record_unknown_items failed: ${error.message}`);
}
