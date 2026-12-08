"use server";

import { addQueueItemWithId, overrideQueueItem, removeQueueItem, reorderQueue } from "@builderqueue/db";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { addSchema, overrideSchema, removeSchema, reorderSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

export type ActionState = { error?: string };

export async function addToQueue(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const input = addSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: "Invalid request." };
  const { base, ...upgrade } = input.data;
  const result = await addQueueItemWithId(await createClient(), upgrade);
  if (!result.ok) return { error: result.message };
  revalidatePath("/dashboard", "layout");
  if (result.warning) return { error: result.warning };
  const baseQuery = base === "builder" ? "&base=builder" : "";
  redirect(
    `/dashboard?account=${upgrade.accountId}${baseQuery}&queued=${result.id}#queued-${result.id}`,
  );
}

export async function reorder(laneId: string, ids: string[]): Promise<ActionState> {
  await requireUser();
  const input = reorderSchema.safeParse({ laneId, ids });
  if (!input.success) return { error: "Invalid request." };
  const result = await reorderQueue(await createClient(), input.data);
  revalidatePath("/dashboard", "layout");
  return result.ok ? { error: result.warning } : { error: result.message };
}

export async function remove(id: string): Promise<ActionState> {
  await requireUser();
  const input = removeSchema.safeParse({ id });
  if (!input.success) return { error: "Invalid request." };
  const result = await removeQueueItem(await createClient(), input.data.id);
  revalidatePath("/dashboard", "layout");
  return result.ok ? { error: result.warning } : { error: result.message };
}

export async function override(_prev: ActionState, formData: FormData): Promise<ActionState> {
  await requireUser();
  const input = overrideSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return { error: input.error.issues[0]?.message ?? "Invalid input." };
  const result = await overrideQueueItem(await createClient(), input.data);
  revalidatePath("/dashboard", "layout");
  return result.ok ? { error: result.warning } : { error: result.message };
}
