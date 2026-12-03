import { describe, expect, it } from "vitest";
import {
  addressSchema,
  birthDateBounds,
  identitySchema,
  isValidBirthDate,
  phoneSchema,
} from "./form-schemas";

const NOW = new Date("2026-11-22T12:00:00.000Z");

describe("birth date", () => {
  it("computes the bounds", () => {
    expect(birthDateBounds(NOW)).toEqual({
      min: "1906-11-22",
      max: "2026-11-22",
    });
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
  const base = {
    firstName: "Amin",
    lastName: "",
    gender: "",
    birthDate: "1990-04-21",
  };

  it("accepts empty optional fields and names in other scripts", () => {
    expect(
      identitySchema.safeParse({
        firstName: "",
        lastName: "",
        gender: "",
        birthDate: "",
      }).success,
    ).toBe(true);

    expect(
      identitySchema.safeParse({
        ...base,
        firstName: "امین",
      }).success,
    ).toBe(true);
  });

  it("accepts PREFER_NOT_TO_SAY as gender", () => {
    expect(
      identitySchema.safeParse({
        ...base,
        gender: "PREFER_NOT_TO_SAY",
      }).success,
    ).toBe(true);
  });

  it.each([
    { firstName: "Amin1" },
    { gender: "OTHER" },
    { gender: "male" },
    { birthDate: "2999-01-01" },
    { lastName: "x".repeat(101) },
  ])("rejects %j", (override) => {
    expect(
      identitySchema.safeParse({ ...base, ...override }).success,
    ).toBe(false);
  });
});

describe("phoneSchema", () => {
  it("accepts a valid E.164 number or nothing", () => {
    expect(
      phoneSchema.safeParse({ phone: "+989104590384" }).success,
    ).toBe(true);

    expect(
      phoneSchema.safeParse({ phone: "+442079460958" }).success,
    ).toBe(true);

    expect(phoneSchema.safeParse({ phone: "" }).success).toBe(true);
  });

  it.each([
    "09121234567",
    "+12",
    "+98910",
    "+989104590384x",
    "abc",
  ])("rejects %j", (phone) => {
    expect(phoneSchema.safeParse({ phone }).success).toBe(false);
  });
});

describe("addressSchema", () => {
  const address = {
    label: "Home",
    firstName: "Amin",
    lastName: "Khoddam",
    phone: "+989121234567",
    country: "IR",
    region: "Tehran",
    city: "Tehran",
    street: "Valiasr St., No. 12",
    postalCode: "",
    plate: "",
    unit: "",
    isDefault: false,
  };

  it("accepts a valid address with optional fields empty", () => {
    expect(addressSchema.safeParse(address).success).toBe(true);
  });

  it.each([
    { label: "" },
    { phone: "12" },
    { country: "" },
    { country: "IRN" },
    { street: "x" },
    { city: "" },
  ])("rejects %j", (override) => {
    expect(
      addressSchema.safeParse({ ...address, ...override }).success,
    ).toBe(false);
  });
});