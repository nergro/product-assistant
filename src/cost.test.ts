import { describe, expect, it } from "vitest";
import { calculateCost } from "./cost";

describe("calculateCost", () => {
  const price = { inputPer1M: 2, outputPer1M: 10 };

  it("charges input and output tokens at their own rates", () => {
    // 1000 * $2/1M + 500 * $10/1M = $0.002 + $0.005
    expect(calculateCost({ input_tokens: 1000, output_tokens: 500 }, price)).toBeCloseTo(0.007, 10);
  });

  it("is zero when no tokens were used", () => {
    expect(calculateCost({ input_tokens: 0, output_tokens: 0 }, price)).toBe(0);
  });
});
