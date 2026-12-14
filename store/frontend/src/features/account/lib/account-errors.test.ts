import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { getInvalidFields, getPanelErrorKey, pickFields } from "./account-errors";

const apiError = (code: string | null, body: unknown = {}) =>
  new ApiError("m", "client", 400, body, code);

describe("getPanelErrorKey", () => {
  it.each([
    ["ADDRESS_LIMIT", "addressLimit"],
    ["ADDRESS_NOT_FOUND", "addressNotFound"],
    ["EMAIL_UNCHANGED", "emailUnchanged"],
    ["EMAIL_UNAVAILABLE", "emailUnavailable"],
    ["ADMIN_CANNOT_DELETE", "adminCannotDelete"],
  ])("maps %s", (code, expected) => {
    expect(getPanelErrorKey(apiError(code))).toBe(expected);
  });

  it("falls back for unknown codes, no code and prototype names", () => {
    expect(getPanelErrorKey(apiError("TOKEN_EXPIRED"))).toBeNull();
    expect(getPanelErrorKey(apiError(null))).toBeNull();
    expect(getPanelErrorKey(apiError("constructor"))).toBeNull();
    expect(getPanelErrorKey(new Error("boom"))).toBeNull();
  });
});

describe("getInvalidFields / pickFields", () => {
  const body = {
    details: [
      { field: "phone", messages: ["x"] },
      { field: "street", messages: ["y"] },
      { messages: [] },
      "junk",
    ],
  };

  it("reads the field names the server reported", () => {
    expect(getInvalidFields(apiError("VALIDATION_ERROR", body))).toEqual([
      "phone",
      "street",
    ]);
  });

  it("is empty for anything else", () => {
    expect(getInvalidFields(apiError("VALIDATION_ERROR", "nope"))).toEqual([]);
    expect(getInvalidFields(apiError("VALIDATION_ERROR", { details: "x" }))).toEqual([]);
    expect(getInvalidFields(new Error("boom"))).toEqual([]);
  });

  it("keeps only fields that exist in the form", () => {
    expect(
      pickFields(apiError("VALIDATION_ERROR", body), ["street", "city"] as const),
    ).toEqual(["street"]);
  });
});