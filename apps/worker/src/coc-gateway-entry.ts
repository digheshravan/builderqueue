import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@builderqueue/db";
import { createCocGateway } from "@builderqueue/coc/gateway";

if (existsSync(".env.coc")) process.loadEnvFile(".env.coc");
function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing Clash gateway setting ${name}`);
  return value;
}
const port = Number(process.env.COC_GATEWAY_PORT ?? 3021);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid Clash gateway port.");
const client = createClient<Database>(
  required("NEXT_PUBLIC_SUPABASE_URL"),
  required("SUPABASE_SERVICE_ROLE_KEY"),
  {
    auth: { persistSession: false, autoRefreshToken: false },
  },
);
const server = createCocGateway({
  client,
  token: required("COC_API_TOKEN"),
  secret: required("COC_INTERNAL_SECRET"),
  // Optional: another API address, such as RoyaleAPI's proxy (see @builderqueue/coc).
  base: process.env.COC_API_BASE || undefined,
});
server.listen(port, "127.0.0.1", () =>
  console.log(`Clash gateway listening on loopback port ${port}`),
);
process.once("SIGTERM", () => server.close());
process.once("SIGINT", () => server.close());
