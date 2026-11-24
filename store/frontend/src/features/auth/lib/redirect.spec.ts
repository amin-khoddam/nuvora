
import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/account", "/account"],
    ["/shop/audio?brand=sony", "/shop/audio?brand=sony"],
    ["/products/airpods-pro-2nd-gen", "/products/airpods-pro-2nd-gen"],
    ["/fa/account", "/account"],
    ["/en/shop/audio", "/shop/audio"],
    ["/fa", "/"],
  ])("keeps the internal path %j as %j", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    ["an absolute URL", "https://evil.example"],
    ["a protocol-relative URL", "//evil.example"],
    ["a backslash trick", "/\\evil.example"],
    ["a javascript scheme", "javascript:alert(1)"],
    ["a path that normalises to another host", "/..//evil.example"],
    ["a control character", "/account\nSet-Cookie: x=1"],
    ["an empty value", ""],
    ["an overlong value", `/${"a".repeat(600)}`],
    ["a path without a leading slash", "account"],
    ["the sign-in page itself", "/auth/login"],
    ["another auth page", "/auth/reset-password"],
    ["an auth page behind a locale", "/fa/auth/register"],
  ])("falls back to / for %s", (_label, input) => {
    expect(safeRedirectPath(input)).toBe("/");
  });

  it("falls back for null and undefined", () => {
    expect(safeRedirectPath(null)).toBe("/");
    expect(safeRedirectPath(undefined)).toBe("/");
  });
});
