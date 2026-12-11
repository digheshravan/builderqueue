import { expect, test } from "vitest";
import { importExport } from "../src";
import { fixtureText } from "./fixture";
import { adminClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();

// Security review M5: "Delete my account" removes the auth user, and every saved row must go too.
test.skipIf(!env)("deleting a user removes all of their data", async () => {
  const owner = await testUser(env!);
  const admin = adminClient(env!);
  const now = Math.floor(Date.now() / 1000);
  const imported = await importExport(
    owner.client,
    JSON.stringify({ ...JSON.parse(fixtureText), timestamp: now }),
  );
  if (!imported.ok) throw Error(imported.error.message);

  const rows = async (table: "profiles" | "accounts" | "lanes", column: string, value: string) =>
    (
      await admin
        .from(table)
        .select("*", { count: "exact", head: true })
        .eq(column, value)
        .throwOnError()
    ).count;
  const counts = async () => [
    await rows("profiles", "user_id", owner.id),
    await rows("accounts", "user_id", owner.id),
    await rows("lanes", "account_id", imported.accountId),
  ];

  const [profiles, accounts, lanes] = await counts();
  expect([profiles, accounts]).toEqual([1, 1]);
  expect(lanes).toBeGreaterThan(0);

  expect((await admin.auth.admin.deleteUser(owner.id)).error).toBeNull();
  expect(await counts()).toEqual([0, 0, 0]);
});
