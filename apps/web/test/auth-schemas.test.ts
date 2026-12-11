import { describe, expect, test } from "vitest";
import {
  authErrorMessage,
  codeSchema,
  emailSchema,
  newPasswordSchema,
  passwordSchema,
} from "../src/lib/auth-schemas";

describe("emailSchema", () => {
  test("trims and lower-cases", () => {
    expect(emailSchema.parse("  Player@Example.TEST ")).toBe("player@example.test");
  });
  test("rejects a non-address", () => {
    expect(emailSchema.safeParse("not-an-email").success).toBe(false);
  });
});

describe("codeSchema", () => {
  test("accepts 6 digits with spaces removed", () => {
    expect(codeSchema.parse("123 456")).toBe("123456");
  });
  test.each(["12345", "1234567", "12a456", ""])("rejects %j", (code) => {
    expect(codeSchema.safeParse(code).success).toBe(false);
  });
});

describe("passwordSchema", () => {
  test("accepts letters and numbers, 8+ characters", () => {
    expect(passwordSchema.safeParse("Queue2026").success).toBe(true);
  });
  test.each([
    ["too short", "abc123"],
    ["no number", "onlyletters"],
    ["no letter", "12345678"],
    ["too long", `a1${"x".repeat(71)}`],
  ])("rejects %s", (_why, pw) => {
    expect(passwordSchema.safeParse(pw).success).toBe(false);
  });
});

describe("newPasswordSchema", () => {
  test("needs both entries to match", () => {
    const result = newPasswordSchema.safeParse({ password: "Queue2026", confirm: "Queue2027" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("The two passwords don't match.");
  });
  test("accepts matching entries", () => {
    expect(
      newPasswordSchema.safeParse({ password: "Queue2026", confirm: "Queue2026" }).success,
    ).toBe(true);
  });
});

describe("authErrorMessage", () => {
  test("explains the email rate limit", () => {
    expect(authErrorMessage("over_email_send_rate_limit", "x")).toMatch(/Too many emails/);
  });
  test("falls back for unknown codes", () => {
    expect(authErrorMessage(undefined, "fallback")).toBe("fallback");
  });
});
