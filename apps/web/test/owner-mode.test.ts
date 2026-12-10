import { afterEach, expect, test, vi } from "vitest";
import { ownerModeEmail } from "../src/lib/owner-mode";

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
