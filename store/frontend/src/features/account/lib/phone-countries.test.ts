import { describe, expect, it } from "vitest";
import { filterPhoneCountries, PHONE_COUNTRIES } from "./phone-countries";

const names = (query: string) => filterPhoneCountries(query).map((country) => country.name);

describe("filterPhoneCountries", () => {
  it("returns everything for an empty query", () => {
    expect(filterPhoneCountries("  ")).toHaveLength(PHONE_COUNTRIES.length);
  });

  it("finds by name, ISO code and dial code", () => {
    expect(names("iran")).toContain("Iran");
    expect(names("ir")).toContain("Iran");
    expect(names("98")).toContain("Iran");
    expect(names("+98")).toContain("Iran");
    expect(names("kingdom")).toContain("United Kingdom");
  });

  it("is case-insensitive and returns nothing for nonsense", () => {
    expect(names("IRAN")).toContain("Iran");
    expect(names("zzzzzz")).toEqual([]);
  });
});