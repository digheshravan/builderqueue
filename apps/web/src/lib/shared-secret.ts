import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Constant-time check of a caller's secret against the configured one. False when either is
 * missing or the configured secret is too short to be safe, so an unset env var never opens a route.
 */
export function secretMatches(given: string | null | undefined, expected: string | undefined) {
  if (!given || !expected || expected.length < 32) return false;
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(given), digest(expected));
}

/** The token from an `Authorization: Bearer <token>` header, or null. */
export function bearerToken(header: string | null) {
  const match = header?.match(/^Bearer (\S+)$/);
  return match ? match[1]! : null;
}
