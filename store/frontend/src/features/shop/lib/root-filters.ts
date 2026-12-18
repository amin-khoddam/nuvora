import type { Category, CategoryFilter, FilterOption, RangeFilter } from "../types";

function merge(first: CategoryFilter, all: readonly CategoryFilter[]): CategoryFilter {
  if (first.type === "range") {
    const ranges = all.filter((item): item is RangeFilter => item.type === "range");
    return { ...first, min: Math.min(...ranges.map((range) => range.min)), max: Math.max(...ranges.map((range) => range.max)) };
  }

  const options = new Map<string, FilterOption>();
  for (const filter of all) {
    if (filter.type === "range") continue;
    for (const option of filter.options) if (!options.has(option.value)) options.set(option.value, option);
  }
  return { ...first, options: [...options.values()] };
}

/**
 * Filters for the shop root, which has no category of its own: the ones every top-level category that has
 * filters also offers (same key and type), so each of them can really narrow the whole catalog.
 * Options are merged, the first label wins, and a range takes the widest bounds.
 */
export function getRootFilters(roots: readonly Category[]): CategoryFilter[] {
  const lists = roots.map((root) => root.filters).filter((filters) => filters.length > 0);
  const [first, ...rest] = lists;
  if (!first) return [];

  return first.flatMap((filter) => {
    const matches = [filter];
    for (const list of rest) {
      const match = list.find((item) => item.key === filter.key && item.type === filter.type);
      if (!match) return [];
      matches.push(match);
    }
    return [merge(filter, matches)];
  });
}