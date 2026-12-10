"use server";

import { createImportService, type ImportSummary } from "@builderqueue/db";
import { MAX_EXPORT_BYTES, type ImportDiff } from "@builderqueue/core";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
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
  return {
    status: "ok",
    created: result.created,
    accountId: result.accountId,
    summary: result.summary,
    warnings: result.warnings,
    diff: result.diff,
  };
}
