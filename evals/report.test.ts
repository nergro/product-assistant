import { describe, expect, it } from "vitest";
import { cell, formatScore, renderReport } from "./report";
import { summarize, type EvalRow } from "./scoring";

describe("formatScore", () => {
  it("shows passed/total and a rounded percentage", () => {
    expect(formatScore({ passed: 17, total: 25 })).toBe("17/25 (68%)");
  });

  it("handles an empty group", () => {
    expect(formatScore({ passed: 0, total: 0 })).toBe("0/0 (0%)");
  });
});

describe("cell", () => {
  it("escapes pipes and removes line breaks so the table doesn't break", () => {
    expect(cell("a | b\n  c")).toBe("a \\| b c");
  });
});

describe("renderReport", () => {
  const row: EvalRow = {
    id: "q01",
    type: "simple",
    lang: "lt",
    question: "Kiek kainuoja terasų alyva?",
    expectedProductIds: ["paint-008"],
    mustMention: ["31,50 €"],
    answer: "Kainuoja 31,50 € [paint-008].",
    sourceIds: ["paint-008"],
    retrievedIds: ["paint-008", "paint-007"],
    hit: true,
    correct: true,
    reason: "Mentions the price.",
    costUsd: 0.0003,
    latencyMs: 2000,
    judgeCostUsd: 0.0002,
  };
  const report = renderReport(
    { label: "baseline", date: "2026-12-04", answerModel: "a", judgeModel: "j", embeddingModel: "e", searchMode: "vector" },
    summarize([row]),
    [row],
  );

  it("records the run's settings", () => {
    expect(report).toContain("# Eval run: baseline");
    expect(report).toContain("- Embedding model: e");
    expect(report).toContain("- Search mode: vector");
  });

  it("includes the summary, a row per question and the full answer", () => {
    expect(report).toContain("| Retrieval hit@5 | 1/1 (100%) |");
    expect(report).toContain("| q01 | simple | lt | ✓ | ✓ | Kiek kainuoja terasų alyva? | paint-008 | Mentions the price. |");
    expect(report).toContain("> Kainuoja 31,50 € [paint-008].");
  });
});
