"use server";

import { parseLootAmount } from "@builderqueue/core";
import { refreshAfterSave, saveLoot } from "@builderqueue/db";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

const balanceResource = z.enum(["gold", "elixir", "dark_elixir"]);

export async function saveResourceBalance(_previous: string, form: FormData) {
  await requireUser();
  const account = z.uuid().safeParse(form.get("accountId"));
  const resource = balanceResource.safeParse(form.get("resource"));
  const amount = parseLootAmount(String(form.get("balance") ?? ""));
  if (!account.success || !resource.success || amount === null) {
    return "Enter a valid balance, such as 24.5M or 210K.";
  }
  const field = resource.data === "dark_elixir" ? "dark" : resource.data;
  const client = await createClient();
  try {
    await saveLoot(client, { account_id: account.data, [field]: amount });
  } catch {
    return "Couldn't save loot.";
  }
  const warning = await refreshAfterSave(client, { accountId: account.data });
  revalidatePath("/dashboard", "layout");
  return warning ?? "Balance updated.";
}

export async function saveAccountLoot(_previous: string, form: FormData) {
  await requireUser();
  const account = z.uuid().safeParse(form.get("accountId"));
  if (!account.success) return "Invalid account.";
  const amounts: Record<string, number | null> = {};
  for (const key of ["gold", "elixir", "dark"]) {
    for (const field of [key, `${key}_rate`, `storage_${key}`]) {
      const input = String(form.get(field) ?? "").trim();
      const amount = parseLootAmount(input);
      if (amount === null && !(field.startsWith("storage_") && !input))
        return "Enter valid amounts and daily rates.";
      amounts[field] = amount;
    }
  }
  const client = await createClient();
  try {
    await saveLoot(client, { account_id: account.data, ...amounts });
  } catch {
    return "Couldn't save loot.";
  }
  const warning = await refreshAfterSave(client, { accountId: account.data });
  revalidatePath("/dashboard");
  return warning ?? "Loot saved.";
}
