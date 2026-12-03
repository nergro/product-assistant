import { describe, expect, it } from "vitest";
import { hitAtK, isRefusal, summarize, type EvalRow } from "./scoring";

describe("hitAtK", () => {
  it("is a hit when any expected id is in the top k", () => {
    expect(hitAtK(["a", "b", "c"], ["x", "c"], 5)).toBe(true);
  });

  it("ignores results below the top k", () => {
    expect(hitAtK(["a", "b", "c", "d", "e", "f"], ["f"], 5)).toBe(false);
  });

  it("is never a hit when nothing is expected", () => {
    expect(hitAtK(["a", "b"], [])).toBe(false);
  });
});

describe("isRefusal", () => {
  it("is a refusal when the answer cites no products", () => {
    expect(isRefusal([])).toBe(true);
    expect(isRefusal(["paint-008"])).toBe(false);
  });
});

function row(overrides: Partial<EvalRow>): EvalRow {
  return {
    id: "q",
    type: "simple",
    lang: "lt",
    question: "?",
    expectedProductIds: ["p1"],
    mustMention: [],
    answer: "",
    sourceIds: ["p1"],
    retrievedIds: ["p1"],
    hit: true,
    correct: true,
    reason: "",
    costUsd: 0.001,
    latencyMs: 1000,
    judgeCostUsd: 0.0001,
    ...overrides,
  };
}

describe("summarize", () => {
  const rows = [
    row({ lang: "lt", hit: true, correct: true }),
    row({ lang: "en", hit: false, correct: false, sourceIds: [], costUsd: 0.003, latencyMs: 3000 }),
    row({ type: "need", lang: "lt", hit: true, correct: false }),
    row({ type: "out_of_catalogue", expectedProductIds: [], hit: null, sourceIds: [], correct: true }),
  ];
  const summary = summarize(rows);

  it("measures hit@5 only on questions that have something to find, split by language", () => {
    expect(summary.hitAt5).toEqual({ passed: 2, total: 3 });
    expect(summary.hitAt5Lt).toEqual({ passed: 2, total: 2 });
    expect(summary.hitAt5En).toEqual({ passed: 0, total: 1 });
  });

  it("counts correct answers overall and by type", () => {
    expect(summary.correct).toEqual({ passed: 2, total: 4 });
    expect(summary.correctSimple).toEqual({ passed: 1, total: 2 });
    expect(summary.correctNeed).toEqual({ passed: 0, total: 1 });
  });

  it("separates correct refusals from false ones", () => {
    expect(summary.refusedOutOfCatalogue).toEqual({ passed: 1, total: 1 });
    expect(summary.falseRefusals).toEqual({ passed: 1, total: 3 });
  });

  it("averages cost and latency, and totals the judge cost", () => {
    expect(summary.avgCostUsd).toBeCloseTo(0.0015, 10);
    expect(summary.avgLatencyMs).toBe(1500);
    expect(summary.judgeCostUsd).toBeCloseTo(0.0004, 10);
  });
});
