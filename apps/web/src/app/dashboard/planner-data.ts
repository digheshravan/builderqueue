import "server-only";
import { loadAccountPlan, loadLoot } from "@builderqueue/db";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { requestNow } from "@/lib/now";
import { getTimezone } from "@/lib/profile";
import { createClient } from "@/lib/supabase/server";

/** The selected village for the Walls and Speed-ups pages, or null when it can't be shown. */
export async function loadPlannerVillage(account: string | string[] | undefined) {
  await requireUser();
  if (typeof account !== "string" || !z.uuid().safeParse(account).success) return null;
  const supabase = await createClient();
  const [plan, loot, now, timezone] = await Promise.all([
    loadAccountPlan(supabase, account),
    loadLoot(supabase, account),
    requestNow(),
    getTimezone(),
  ]);
  if (!plan) return null;
  return { plan, loot, now, timezone };
}
