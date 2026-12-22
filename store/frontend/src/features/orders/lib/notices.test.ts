import { describe, expect, it } from "vitest";
import { mergeSeen, unseenExpired } from "./notices";

describe("unseenExpired", () => {
  const expired = [{ id: "a" }, { id: "b" }, { id: "c" }];

  it("drops what was shown before", () => {
    expect(unseenExpired(expired, ["b"])).toEqual([{ id: "a" }, { id: "c" }]);
    expect(unseenExpired(expired, [])).toEqual(expired);
    expect(unseenExpired(expired, ["a", "b", "c", "x"])).toEqual([]);
  });
});

describe("mergeSeen", () => {
  it("adds without repeating", () => {
    expect(mergeSeen(["a", "b"], ["b", "c"])).toEqual(["a", "b", "c"]);
  });

  it("keeps the newest when it gets long", () => {
    expect(mergeSeen(["a", "b", "c"], ["d"], 3)).toEqual(["b", "c", "d"]);
  });
});