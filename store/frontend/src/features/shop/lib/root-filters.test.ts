import { describe, expect, it } from "vitest";
import type { Category, CategoryFilter } from "../types";
import { getRootFilters } from "./root-filters";

const select = (key: string, values: string[]) =>
  ({ key, label: key, type: "multiselect", options: values.map((value) => ({ value, label: value.toUpperCase() })) }) as unknown as CategoryFilter;
const range = (min: number, max: number) => ({ key: "price", label: "Price", type: "range", min, max, step: 1, unit: null, presets: [] }) as unknown as CategoryFilter;
const root = (id: string, filters: CategoryFilter[]) => ({ id, slug: id, name: id, image: null, filters, children: [] }) as Category;

describe("getRootFilters", () => {
  it("is empty without categories or without any filters", () => {
    expect(getRootFilters([])).toEqual([]);
    expect(getRootFilters([root("a", []), root("b", [])])).toEqual([]);
  });

  it("keeps only the filters every category with filters has, and merges their options", () => {
    const result = getRootFilters([
      root("audio", [select("brand", ["sony", "jbl"]), select("color", ["black"])]),
      root("tv", [select("brand", ["lg", "sony"]), range(10, 100)]),
    ]);

    expect(result.map((filter) => filter.key)).toEqual(["brand"]);
    expect(result[0]).toMatchObject({ options: [{ value: "sony" }, { value: "jbl" }, { value: "lg" }] });
  });

  it("widens a range", () => {
    const result = getRootFilters([root("a", [range(10, 100)]), root("b", [range(5, 500)])]);

    expect(result[0]).toMatchObject({ key: "price", min: 5, max: 500 });
  });

  it("ignores categories that define no filters", () => {
    expect(getRootFilters([root("a", [select("brand", ["x"])]), root("empty", [])]).map((filter) => filter.key)).toEqual(["brand"]);
  });

  it("does not mix up filters with the same key but another type", () => {
    expect(getRootFilters([root("a", [range(1, 2)]), root("b", [select("price", ["x"])])])).toEqual([]);
  });
});