import { describe, expect, it } from "vitest";
import { isSafeGatewayUrl } from "./safe-redirect";

describe("isSafeGatewayUrl", () => {
  it.each([
    "https://bank.example.com/pay/abc",
    "https://nuvora.example.com/fa/payments/gateway#authority=abc",
    "http://localhost:3000/en/payments/gateway#authority=abc",
    "http://127.0.0.1:3000/en/payments/gateway",
  ])("accepts %s", (url) => {
    expect(isSafeGatewayUrl(url)).toBe(true);
  });

  it.each([
    "http://bank.example.com/pay",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//evil.example",
    "/relative/path",
    "ftp://x.test",
    "http://localhost.evil.example/pay",
    "",
    "not a url",
  ])("refuses %j", (url) => {
    expect(isSafeGatewayUrl(url)).toBe(false);
  });
});