"use server";

import { createImportService, recordUnknownItems, type ImportSummary } from "@builderqueue/db";
import {
  findUnknownItems,
  MAX_EXPORT_BYTES,
  parseExport,
  staticData,
  type ImportDiff,
} from "@builderqueue/core";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/auth";
import { nameImportedVillage } from "@/lib/coc-lookup";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type ImportState =
  | { status: "idle" }
  | { status: "error"; message: string; issues: string[] }
  | {
      status: "ok";
      created: boolean;
      accountId: string;
      summary: ImportSummary;
      warnings: string[];
      diff?: ImportDiff;
    };

export async function importAction(_prev: ImportState, formData: FormData): Promise<ImportState> {
  const user = await requireUser();
  const raw = formData.get("export");
  if (typeof raw !== "string" || raw.trim() === "") {
    return { status: "error", message: "Paste your export or choose a file first.", issues: [] };
  }
  if (new TextEncoder().encode(raw).length > MAX_EXPORT_BYTES) {
    return { status: "error", message: "Export is larger than 1 MB.", issues: [] };
  }

  const supabase = await createClient();
  const result = await createImportService(supabase)(user.id, raw, { kind: "web" });
  // Log unknown IDs even when the import is refused (e.g. an older export): the IDs are still
  // real game data the static file lacks.
  await logUnknownItems(raw);
  if (!result.ok) {
    // Never echo DB internals to the browser.
    const message =
      result.error.code === "db_error"
        ? "Couldn't save the import. Please try again."
        : result.error.message;
    if (result.error.code === "db_error") console.error("[import] db error:", result.error.message);
    return { status: "error", message, issues: (result.error.issues ?? []).slice(0, 10) };
  }

  revalidatePath("/", "layout");
  // Exports carry no player name: look it up after responding, so importing stays fast.
  after(() => nameImportedVillage(supabase, user.id, result.accountId));
  return {
    status: "ok",
    created: result.created,
    accountId: result.accountId,
    summary: result.summary,
    warnings: result.warnings,
    diff: result.diff,
  };
}

/** Best effort: a logging failure never affects the import, it's only reported. */
async function logUnknownItems(raw: string) {
  const parsed = parseExport(raw);
  const items = parsed.ok ? findUnknownItems(parsed.value, staticData) : [];
  if (items.length === 0) return;
  const admin = createAdminClient();
  if (!admin) {
    console.warn("[import] SUPABASE_SERVICE_ROLE_KEY not set; unknown item IDs not logged.");
    return;
  }
  try {
    await recordUnknownItems(admin, items);
  } catch (error) {
    console.error("[import] couldn't log unknown item IDs:", (error as Error).message);
  }
}
