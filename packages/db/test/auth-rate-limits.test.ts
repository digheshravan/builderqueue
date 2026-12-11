import { randomUUID } from "node:crypto";
import { afterEach, expect, test } from "vitest";
import { adminClient, anonClient, localSupabase, testUser } from "./supabase";

const env = localSupabase();
const cleanup: string[] = [];
afterEach(async () => {
  for (const id of cleanup.splice(0))
    expect((await adminClient(env!).auth.admin.deleteUser(id)).error).toBeNull();
});

test.skipIf(!env)("auth_rate_check allows up to the limit, then refuses", async () => {
  const admin = adminClient(env!);
  const bucket = `test:${randomUUID()}`;
  const results: (boolean | null)[] = [];
  for (let i = 0; i < 4; i++) {
    const { data, error } = await admin.rpc("auth_rate_check", {
      p_bucket: bucket,
      p_max: 3,
      p_window_sec: 60,
    });
    expect(error).toBeNull();
    results.push(data);
  }
  expect(results).toEqual([true, true, true, false]);
  // A refused attempt isn't recorded, and other buckets are separate.
  const { count } = await admin
    .from("auth_attempts")
    .select("*", { count: "exact", head: true })
    .eq("bucket", bucket);
  expect(count).toBe(3);
  const other = await admin.rpc("auth_rate_check", {
    p_bucket: `${bucket}:other`,
    p_max: 3,
    p_window_sec: 60,
  });
  expect(other.data).toBe(true);
  await admin.from("auth_attempts").delete().like("bucket", `${bucket}%`).throwOnError();
});

test.skipIf(!env)("only the server can use the auth limits", async () => {
  const user = await testUser(env!);
  cleanup.push(user.id);
  for (const client of [anonClient(env!), user.client]) {
    const call = await client.rpc("auth_rate_check", {
      p_bucket: "x",
      p_max: 1,
      p_window_sec: 60,
    });
    expect(call.error?.code).toBe("42501");
    const read = await client.from("auth_attempts").select("*");
    expect(read.error?.code).toBe("42501");
  }
});
