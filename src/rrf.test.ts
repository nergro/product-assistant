import { describe, expect, it } from "vitest";
import { reciprocalRankFusion } from "./rrf";

describe("reciprocalRankFusion", () => {
  it("scores each id by 1 / (k + rank), summed over the lists", () => {
    const fused = reciprocalRankFusion([["a", "b"], ["b"]], 60);
    expect(fused).toEqual([
      { id: "b", score: 1 / 62 + 1 / 61 },
      { id: "a", score: 1 / 61 },
    ]);
  });

  it("ranks an id found by both lists above one found first by only one", () => {
    // "x" is 1st in the vector list only; "y" is 2nd in both lists.
    const fused = reciprocalRankFusion([["x", "y"], ["z", "y"]]);
    expect(fused[0]?.id).toBe("y");
  });

  it("keeps ids that appear in only one list", () => {
    const ids = reciprocalRankFusion([["a"], ["b"]]).map((item) => item.id);
    expect(ids.sort()).toEqual(["a", "b"]);
  });

  it("returns nothing for empty lists", () => {
    expect(reciprocalRankFusion([[], []])).toEqual([]);
  });
});
