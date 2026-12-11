import type { Database } from "@builderqueue/db";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { isLocalHost, ownerModeEmail } from "../owner-mode";

const PUBLIC_PATHS = ["/", "/login", "/auth"];

/**
 * Local no-sign-in mode (development builds only, see ownerModeEmail): when OWNER_EMAIL and
 * SUPABASE_SERVICE_ROLE_KEY are set, every visitor is signed in as the owner with a one-time
 * magic-link token made on the server. RLS stays on; the service key never leaves the server.
 */
async function signInOwner(supabase: ReturnType<typeof createServerClient<Database>>) {
  const email = ownerModeEmail();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!email || !serviceKey) return false;
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (error || !data.properties?.hashed_token) {
    console.error("Owner sign-in failed: could not create a login token.", error?.message);
    return false;
  }
  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: data.properties.hashed_token,
    type: "magiclink",
  });
  if (verifyError) console.error("Owner sign-in failed.", verifyError.message);
  return !verifyError;
}

/** Refreshes the Supabase session cookie, signs in the owner when configured, else redirects to login. */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(toSet) {
          for (const { name, value } of toSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of toSet) response.cookies.set(name, value, options);
        },
      },
    },
  );

  // getClaims() validates the JWT; don't run other code between client creation and this call.
  const { data } = await supabase.auth.getClaims();
  let signedIn = Boolean(data?.claims?.sub);
  const path = request.nextUrl.pathname;
  const ownerMode = ownerModeEmail() !== null && isLocalHost(request.nextUrl.hostname);

  if (!signedIn && ownerMode && !path.startsWith("/api/coc/")) {
    signedIn = await signInOwner(supabase);
  }

  // Open straight to the dashboard: the landing and login pages aren't needed.
  if (signedIn && ownerMode && (path === "/" || path === "/login")) {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    const redirect = NextResponse.redirect(url);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  const isPublic = PUBLIC_PATHS.some((p) => path === p || (p !== "/" && path.startsWith(`${p}/`)));
  if (!signedIn && !isPublic && !path.startsWith("/api/coc/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}
