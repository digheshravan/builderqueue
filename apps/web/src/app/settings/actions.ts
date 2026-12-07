"use server";

import { setBuilderCount } from "@builderqueue/db";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { builderCountSchema, settingsSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

export type SaveState = { status: "idle" | "ok" | "error"; message?: string };

const invalid = (message = "Invalid input."): SaveState => ({ status: "error", message });

// Phase 4 regenerates pending reminders after either of these (CLAUDE.md rule 5).

export async function saveSettings(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  const input = settingsSchema.safeParse({
    ...Object.fromEntries(formData),
    quiet: formData.get("quiet") === "on",
  });
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const s = input.data;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .update({
      timezone: s.timezone,
      sleep_start: s.sleepStart,
      sleep_end: s.sleepEnd,
      wake_buffer_min: s.wakeBufferMin,
      warn_hours: s.warnHours,
      quiet: s.quiet,
    })
    .eq("user_id", user.id)
    .select("user_id");
  if (error || !data.length) return invalid("Couldn't save your settings.");

  revalidatePath("/", "layout");
  return { status: "ok", message: "Saved." };
}

export async function saveBuilderCount(_prev: SaveState, formData: FormData): Promise<SaveState> {
  await requireUser();
  const input = builderCountSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const result = await setBuilderCount(await createClient(), input.data);
  if (!result.ok) return invalid(result.message);
  revalidatePath("/", "layout");
  return { status: "ok", message: "Saved." };
}
