import { timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { Database } from "@builderqueue/db";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createCocService } from "./service";

function matchesSecret(header: string | undefined, secret: string) {
  const actual = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function requestBody(req: IncomingMessage) {
  const bytes: Buffer[] = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    const buffer = Buffer.from(chunk);
    size += buffer.length;
    if (size > 1024) {
      req.resume();
      return null;
    }
    bytes.push(buffer);
  }
  try {
    return JSON.parse(Buffer.concat(bytes).toString("utf8")) as Record<string, unknown> | null;
  } catch {
    return null;
  }
}

function reply(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store" });
  res.end(JSON.stringify(body));
}

/** The self-hosted gateway: the Clash service behind a loopback HTTP server and a shared secret. */
export function createCocGateway({
  client,
  token,
  secret,
  base,
  request = fetch,
  clock = Date.now,
}: {
  client: SupabaseClient<Database>;
  token: string;
  secret: string;
  base?: string;
  request?: typeof fetch;
  clock?: () => number;
}) {
  if (secret.length < 32 || !token)
    throw new Error("Clash gateway is missing its server credentials.");
  const service = createCocService({ client, token, base, request, clock });

  async function handle(req: IncomingMessage, res: ServerResponse) {
    if (req.url !== "/internal/coc" || req.method !== "POST")
      return reply(res, 404, { error: "not_found" });
    if (!matchesSecret(req.headers.authorization, secret)) {
      req.resume();
      return reply(res, 401, { error: "unauthorized" });
    }
    const { status, body } = await service.handle(await requestBody(req));
    return reply(res, status, body);
  }

  return createServer({ requestTimeout: 12000, headersTimeout: 10000 }, (req, res) => {
    void handle(req, res).catch(() => reply(res, 503, { error: "coc_unavailable" }));
  });
}
