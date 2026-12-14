import type { NextRequest } from "next/server";
import { updateSession } from "./lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

// Telegram and the reminder schedule call the /api/telegram/ and /api/reminders/ routes with
// their own shared secrets, not a login, so they skip the session check (it would redirect them).
export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|robots\\.txt$|api/telegram/|api/reminders/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
