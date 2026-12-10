/**
 * Local no-sign-in mode: the owner account every visitor is signed in as, or null.
 * Never on in a production build (Vercel, `next start`), so the live site always asks for login.
 */
export function ownerModeEmail(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return process.env.OWNER_EMAIL || null;
}
