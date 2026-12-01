import { describe, expect, it } from "vitest";
import { addressSchema, birthDateBounds, identitySchema, isValidBirthDate, phoneSchema } from "./form-schemas";

const NOW = new Date("2026-11-22T12:00:00.000Z");

describe("birth date", () => {
  it("computes the bounds", () => {
    expect(birthDateBounds(NOW)).toEqual({ min: "1906-11-22", max: "2026-11-22" });
  });

  it.each([
    ["", true],
    ["1990-04-21", true],
    ["2026-11-22", true],
    ["2026-11-23", false],
    ["1906-11-21", false],
    ["1990-02-30", false],
    ["21/04/1990", false],
  ])("%j is %s", (value, expected) => {
    expect(isValidBirthDate(value, NOW)).toBe(expected);
  });
});

describe("identitySchema", () => {
  const base = { firstName: "Amin", lastName: "", nationality: "IR", birthDate: "1990-04-21" };

  it("accepts empty optional fields and names in other scripts", () => {
    expect(identitySchema.safeParse({ firstName: "", lastName: "", nationality: "", birthDate: "" }).success).toBe(true);
    expect(identitySchema.safeParse({ ...base, firstName: "امین" }).success).toBe(true);
  });

  it.each([{ firstName: "Amin1" }, { nationality: "IRN" }, { birthDate: "2999-01-01" }, { lastName: "x".repeat(101) }])(
    "rejects %j",
    (override) => {
      expect(identitySchema.safeParse({ ...base, ...override }).success).toBe(false);
    },
  );
});

describe("phoneSchema", () => {
  it("needs a country code, or nothing", () => {
    expect(phoneSchema.safeParse({ phone: "+98 912 123 4567" }).success).toBe(true);
    expect(phoneSchema.safeParse({ phone: "" }).success).toBe(true);
    expect(phoneSchema.safeParse({ phone: "09121234567" }).success).toBe(false);
    expect(phoneSchema.safeParse({ phone: "+12" }).success).toBe(false);
  });
});

describe("addressSchema", () => {
  const address = {
    label: "Home", firstName: "Amin", lastName: "Khoddam", phone: "09121234567", country: "IR",
    region: "Tehran", city: "Tehran", street: "Valiasr St., No. 12", postalCode: "", plate: "", unit: "", isDefault: false,
  };

  it("accepts a valid address with optional fields empty", () => {
    expect(addressSchema.safeParse(address).success).toBe(true);
  });

  it.each([{ label: "" }, { phone: "12" }, { country: "" }, { country: "IRN" }, { street: "x" }, { city: "" }])(
    "rejects %j",
    (override) => {
      expect(addressSchema.safeParse({ ...address, ...override }).success).toBe(false);
    },
  );
});