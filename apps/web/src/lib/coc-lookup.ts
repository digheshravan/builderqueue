import "server-only";
import { cocProfileResult } from "@builderqueue/core";
import type { Database } from "@builderqueue/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adoptedNickname } from "./coc-nickname";
import { hostedCocService } from "./coc-service";

export type ClashRequest = {
  operation: "profile" | "verify";
  userId: string;
  tag: string;
  token?: string;
};

/**
 * The Clash answer for an already-authorized request: from the in-process service when the
 * hosted site has COC_API_TOKEN, else from the self-hosted gateway. null when neither is set up.
 */
export async function askClash(request: ClashRequest) {
  const service = hostedCocService();
  if (service) return service.handle(request);
  const endpoint = new URL(process.env.COC_GATEWAY_URL ?? "");
  if (
    endpoint.protocol !== "https:" &&
    !(endpoint.protocol === "http:" && endpoint.hostname === "127.0.0.1")
  )
    return null;
  const secret = process.env.COC_INTERNAL_SECRET;
  if (!secret) return null;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${secret}`, "content-type": "application/json" },
    body: JSON.stringify(request),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  return { status: response.status, body: (await response.json()) as unknown };
}

/**
 * Saves the in-game name over a nickname that is still the bare tag (see adoptedNickname). The
 * update is conditional on the nickname being unchanged, so a rename in between always wins.
 * Returns whether a name was saved.
 */
export async function adoptProfileName(
  supabase: SupabaseClient<Database>,
  account: { id: string; nickname: string },
  tag: string,
  body: unknown,
) {
  const result = cocProfileResult.safeParse(body);
  const name = adoptedNickname(account.nickname, tag, result.success ? result.data : null);
  if (!name) return false;
  const { data } = await supabase
    .from("accounts")
    .update({ nickname: name })
    .eq("id", account.id)
    .eq("nickname", tag)
    .select("id");
  return !!data?.length;
}

/** Best effort, after an import: names a village still called by its tag after its player. */
export async function nameImportedVillage(
  supabase: SupabaseClient<Database>,
  userId: string,
  accountId: string,
) {
  try {
    const { data: account } = await supabase
      .from("accounts")
      .select("id,tag,nickname")
      .eq("id", accountId)
      .maybeSingle();
    if (!account || account.nickname !== account.tag) return;
    const answer = await askClash({ operation: "profile", userId, tag: account.tag });
    if (answer) await adoptProfileName(supabase, account, account.tag, answer.body);
  } catch {
    // The village keeps its tag as its name; the village page tries again on its next load.
  }
}
