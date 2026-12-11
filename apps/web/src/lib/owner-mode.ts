/**
 * Local no-sign-in mode: the owner account every visitor is signed in as, or null.
 * Never on in a production build (Vercel, `next start`), so the live site always asks for login.
 */
export function ownerModeEmail(): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return process.env.OWNER_EMAIL || null;
}

/**
 * Owner mode only answers requests addressed to this computer. The dev server also listens on
 * its network address, and other devices there get the normal sign-in page.
 */
export function isLocalHost(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
}
