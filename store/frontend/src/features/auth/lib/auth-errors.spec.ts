import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getAuthErrorPath, isTokenError } from "./auth-errors";

const apiError = (status: number, code: string | null, body: unknown = {}) =>
  new ApiError("m", status >= 500 ? "server" : "client", status, body, code);

describe("getAuthErrorPath", () => {
  it.each([
    ["INVALID_CREDENTIALS", "errors.invalidCredentials"],
    ["EMAIL_NOT_VERIFIED", "errors.emailNotVerified"],
    ["ACCOUNT_SUSPENDED", "errors.accountSuspended"],
    ["TOKEN_EXPIRED", "errors.tokenExpired"],
    ["TOKEN_ALREADY_USED", "errors.tokenUsed"],
    ["INVALID_CURRENT_PASSWORD", "errors.invalidCurrentPassword"],
  ])("maps %s", (code, expected) => {
    expect(getAuthErrorPath(apiError(400, code))).toBe(expected);
  });

  it("reads the reason of a weak password from the response details", () => {
    const body = { details: [{ field: "password", messages: ["BREACHED"] }] };
    expect(getAuthErrorPath(apiError(400, "WEAK_PASSWORD", body))).toBe("passwordIssues.BREACHED");
  });

  it("ignores unknown weak-password reasons and malformed details", () => {
    expect(getAuthErrorPath(apiError(400, "WEAK_PASSWORD", { details: [{ messages: ["<script>"] }] }))).toBe(
      "errors.weakPassword",
    );
    expect(getAuthErrorPath(apiError(400, "WEAK_PASSWORD", "nope"))).toBe("errors.weakPassword");
  });

  it("never lets a server-supplied code reach prototype members", () => {
    expect(getAuthErrorPath(apiError(400, "constructor"))).toBe("errors.generic");
    expect(getAuthErrorPath(apiError(400, "__proto__"))).toBe("errors.generic");
  });

  it("maps rate limiting, network, timeout and unknown failures", () => {
    expect(getAuthErrorPath(apiError(429, "TOO_MANY_REQUESTS"))).toBe("errors.tooManyRequests");
    expect(getAuthErrorPath(new ApiError("m", "network"))).toBe("errors.network");
    expect(getAuthErrorPath(new ApiError("m", "timeout"))).toBe("errors.timeout");
    expect(getAuthErrorPath(new Error("boom"))).toBe("errors.generic");
  });
});

describe("isTokenError", () => {
  it("recognises the three token failures only", () => {
    expect(isTokenError(apiError(400, "TOKEN_INVALID"))).toBe(true);
    expect(isTokenError(apiError(400, "TOKEN_EXPIRED"))).toBe(true);
    expect(isTokenError(apiError(400, "TOKEN_ALREADY_USED"))).toBe(true);
    expect(isTokenError(apiError(401, "INVALID_CREDENTIALS"))).toBe(false);
    expect(isTokenError(new ApiError("m", "network"))).toBe(false);
  });
});