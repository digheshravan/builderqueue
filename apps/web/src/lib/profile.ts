import "server-only";
import { DEFAULT_TIMEZONE, type DailyWindow } from "@builderqueue/core";
import { createClient } from "./supabase/server";

export async function getTimezone(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("timezone").maybeSingle();
  return data?.timezone ?? DEFAULT_TIMEZONE;
}

export async function getProfile() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select(
      "timezone, sleep_start, sleep_end, wake_buffer_min, warn_hours, warn_kinds, telegram_chat_id, quiet",
    )
    .single();
  if (error) throw new Error(error.message);
  return data;
}

export async function getSleepWindow(): Promise<DailyWindow> {
  const p = await getProfile();
  return { start: p.sleep_start, end: p.sleep_end, timeZone: p.timezone };
}
