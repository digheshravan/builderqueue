"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type RenameState = { status: "idle" | "ok" | "error"; message?: string };

const renameSchema = z.object({
  accountId: z.uuid(),
  nickname: z
    .string()
    .trim()
    .min(1, "Nickname can't be empty.")
    .max(40, "Keep it under 40 characters."),
});

export async function renameAccount(_prev: RenameState, formData: FormData): Promise<RenameState> {
  await requireUser();
  const parsed = renameSchema.safeParse({
    accountId: formData.get("accountId"),
    nickname: formData.get("nickname"),
  });
  if (!parsed.success)
    return { status: "error", message: parsed.error.issues[0]?.message ?? "Invalid input." };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("accounts")
    .update({ nickname: parsed.data.nickname })
    .eq("id", parsed.data.accountId)
    .select("id");
  if (error || !data?.length) return { status: "error", message: "Couldn't rename that account." };

  revalidatePath("/", "layout");
  return { status: "ok", message: "Saved." };
}
