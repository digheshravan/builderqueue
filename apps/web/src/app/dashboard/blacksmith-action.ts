"use server";

import { equipmentPlan, MAX_EQUIPMENT_PRIORITIES, parseExport } from "@builderqueue/core";
import { loadBlacksmithPlan, saveBlacksmithPlan } from "@builderqueue/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const equipmentId = z.number().int().min(90_000_000).max(90_999_999);
const ore = z.number().int().min(0).max(2_147_483_647).nullable();
const operationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("target"), id: equipmentId, target: z.number().int().min(2).max(99) }),
  z.object({ kind: z.literal("remove"), id: equipmentId }),
  z.object({ kind: z.literal("reorder"), ids: z.array(equipmentId).max(64) }),
  z.object({
    kind: z.literal("balances"),
    balances: z.object({ shiny: ore, glowy: ore, starry: ore }),
  }),
]);
export type BlacksmithOperation = z.infer<typeof operationSchema>;
const requestSchema = z.object({
  accountId: z.uuid(),
  revision: z.number().int().nonnegative(),
  operation: operationSchema,
});

export async function changeBlacksmith(
  accountId: string,
  revision: number,
  operation: BlacksmithOperation,
) {
  const user = await requireUser();
  const input = requestSchema.safeParse({ accountId, revision, operation });
  if (!input.success) return "Check the equipment target or ore amounts and try again.";
  const op = input.data.operation;
  const client = await createClient();
  const { data: account, error } = await client
    .from("accounts")
    .select("last_export_at, raw_export")
    .eq("id", accountId)
    .eq("user_id", user.id)
    .maybeSingle();
  if (error || !account?.last_export_at) return "Import your village before planning equipment.";
  const parsed = parseExport(account.raw_export);
  if (!parsed.ok) return "Re-import your village before planning equipment.";

  try {
    const saved = await loadBlacksmithPlan(client, accountId);
    if (saved.revision !== revision) return "Your priorities changed. Reload and try again.";
    const plan = equipmentPlan(parsed.value, saved.priorities);
    if (!plan.blacksmith) return "The Blacksmith is unavailable in your latest export.";

    if (op.kind === "balances") saved.balances = op.balances;
    if (op.kind === "target") {
      const option = plan.options.find(({ id }) => id === op.id);
      if (!option?.targets.some(({ level }) => level === op.target)) {
        return "That equipment target is unavailable in your latest export.";
      }
      const active = plan.queue.some(({ id }) => id === op.id);
      if (!active && plan.queue.length >= MAX_EQUIPMENT_PRIORITIES) {
        return "Remove a priority before adding another upgrade.";
      }
      if (active) {
        saved.priorities = saved.priorities.map((row) =>
          row.id === op.id ? { id: op.id, target: op.target } : row,
        );
      } else {
        saved.priorities = [
          ...saved.priorities.filter(({ id }) => id !== op.id),
          { id: op.id, target: op.target },
        ];
      }
    }
    if (op.kind === "remove") saved.priorities = saved.priorities.filter(({ id }) => id !== op.id);
    if (op.kind === "reorder") {
      const active = new Map(plan.queue.map(({ id, target }) => [id, { id, target }]));
      if (
        new Set(op.ids).size !== active.size ||
        op.ids.length !== active.size ||
        op.ids.some((id) => !active.has(id))
      )
        return "Your priorities changed. Reload and try again.";
      const ordered = op.ids.map((id) => active.get(id)!).values();
      saved.priorities = saved.priorities.map((row) =>
        active.has(row.id) ? ordered.next().value! : row,
      );
    }
    await saveBlacksmithPlan(client, accountId, account.last_export_at, saved);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "message" in error &&
      error.message === "blacksmith_changed"
    ) {
      return "Your priorities or export changed. Reload and try again.";
    }
    return "Couldn't save the Blacksmith plan.";
  }

  revalidatePath("/dashboard");
  return null;
}
