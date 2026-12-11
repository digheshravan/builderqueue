"use server";

import { refreshAfterSave, setBuilderCount } from "@builderqueue/db";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { builderCountSchema, settingsSchema } from "@/lib/schemas";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export type SaveState = { status: "idle" | "ok" | "error"; message?: string };

const invalid = (message = "Invalid input."): SaveState => ({ status: "error", message });

export async function saveSettings(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  const input = settingsSchema.safeParse({
    ...Object.fromEntries(formData),
    warnKinds: formData.getAll("warnKinds"),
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
      warn_kinds: s.warnKinds,
    })
    .eq("user_id", user.id)
    .select("user_id");
  if (error || !data.length) return invalid("Couldn't save your settings.");

  const warning = await refreshAfterSave(supabase, { userId: user.id });
  revalidatePath("/", "layout");
  return { status: "ok", message: warning ?? "Saved." };
}

export async function saveBuilderCount(_prev: SaveState, formData: FormData): Promise<SaveState> {
  await requireUser();
  const input = builderCountSchema.safeParse(Object.fromEntries(formData));
  if (!input.success) return invalid(input.error.issues[0]?.message);
  const result = await setBuilderCount(await createClient(), input.data);
  if (!result.ok) return invalid(result.message);
  revalidatePath("/", "layout");
  return { status: "ok", message: result.warning ?? "Saved." };
}

export async function connectTelegram() {
  await requireUser();
  const username = process.env.TELEGRAM_BOT_USERNAME;
  if (!username || !/^[a-z0-9_]+bot$/i.test(username)) {
    throw new Error("Telegram connection is unavailable.");
  }
  const client = await createClient();
  const { data, error } = await client.rpc("issue_telegram_link");
  if (error || !data) redirect("/settings");
  redirect(`https://t.me/${username}?start=${data}`);
}

/**
 * Security review M5: deletes the signed-in user's login and everything they saved. Every table
 * cascades from auth.users, so removing the user removes their villages, queues, reminders, loot,
 * plans, Telegram link and settings. The user must type DELETE to confirm.
 */
export async function deleteMyAccount(_prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  if (String(formData.get("confirm") ?? "").trim() !== "DELETE")
    return invalid("Type DELETE in capitals to confirm.");
  const admin = createAdminClient();
  if (!admin) return invalid("Account deletion is unavailable right now.");
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return invalid("Couldn't delete your account. Try again.");
  // The login is gone; clear this browser's session cookies too.
  await (await createClient()).auth.signOut({ scope: "local" });
  redirect("/login?notice=account-deleted");
}

export async function disconnectTelegram(): Promise<SaveState> {
  await requireUser();
  const client = await createClient();
  const { error } = await client.rpc("disconnect_telegram");
  if (error) return invalid("Couldn't disconnect Telegram. Try again.");
  revalidatePath("/settings");
  return { status: "ok", message: "Telegram disconnected." };
}
