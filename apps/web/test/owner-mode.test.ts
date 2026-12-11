import { afterEach, expect, test, vi } from "vitest";
import { isLocalHost, ownerModeEmail } from "../src/lib/owner-mode";

afterEach(() => vi.unstubAllEnvs());

test("auto sign-in is local only: a production build always requires login", () => {
  vi.stubEnv("OWNER_EMAIL", "owner@example.test");
  vi.stubEnv("NODE_ENV", "development");
  expect(ownerModeEmail()).toBe("owner@example.test");
  vi.stubEnv("NODE_ENV", "production");
  expect(ownerModeEmail()).toBeNull();
});

test("no owner email means normal sign-in", () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("OWNER_EMAIL", "");
  expect(ownerModeEmail()).toBeNull();
});

test("owner mode answers only requests addressed to this computer", () => {
  for (const host of ["localhost", "127.0.0.1", "[::1]"]) expect(isLocalHost(host)).toBe(true);
  for (const host of [
    "172.30.1.5",
    "192.168.1.10",
    "builderqueue.vercel.app",
    "localhost.evil.test",
  ])
    expect(isLocalHost(host)).toBe(false);
});
