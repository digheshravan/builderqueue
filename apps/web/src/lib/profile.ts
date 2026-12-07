import "server-only";
import { DEFAULT_TIMEZONE } from "@builderqueue/core";
import { createClient } from "./supabase/server";

export async function getTimezone(): Promise<string> {
  const supabase = await createClient();
  const { data } = await supabase.from("profiles").select("timezone").maybeSingle();
  return data?.timezone ?? DEFAULT_TIMEZONE;
}
