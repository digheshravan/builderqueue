import { describe, expect, test } from "vitest";
import type { CocProfileResult } from "@builderqueue/core/coc-profile";
import { adoptedNickname } from "../src/lib/coc-nickname";

const tag = "#LR829QJQP";
const result = (name: string, profileTag = tag): CocProfileResult => ({
  status: "available",
  profile: { tag: profileTag, name, townHallLevel: 15, expLevel: 200, trophies: 4000, heroes: [] },
  fetchedAt: "2026-12-14T17:00:00Z",
  verified: false,
});

describe("adoptedNickname", () => {
  test("replaces the tag placeholder with the in-game name", () => {
    expect(adoptedNickname(tag, tag, result("Shravan"))).toBe("Shravan");
    expect(adoptedNickname(tag, tag, result("  Shravan  "))).toBe("Shravan");
  });

  test("never replaces a name the player chose", () => {
    expect(adoptedNickname("Main", tag, result("Shravan"))).toBeNull();
  });

  test("ignores missing, mismatched or unusable profiles", () => {
    expect(adoptedNickname(tag, tag, undefined)).toBeNull();
    expect(
      adoptedNickname(tag, tag, { ...result("x"), status: "unavailable", profile: null }),
    ).toBeNull();
    expect(adoptedNickname(tag, tag, result("Shravan", "#OTHER"))).toBeNull();
    expect(adoptedNickname(tag, tag, result("   "))).toBeNull();
    expect(adoptedNickname(tag, tag, result("x".repeat(41)))).toBeNull();
  });
});
