// Pure scoring logic for the evals – no I/O, so it can be unit tested.
import { z } from "zod";

export const evalQuestionSchema = z.object({
  id: z.string(),
  type: z.enum(["simple", "need", "out_of_catalogue"]),
  lang: z.enum(["lt", "en"]),
  question: z.string().min(1),
  /** Any of these in the top 5 counts as a retrieval hit. Empty for out-of-catalogue questions. */
  expectedProductIds: z.array(z.string()),
  /** Key facts a correct answer must contain – given to the judge. */
  mustMention: z.array(z.string()),
});

export type EvalQuestion = z.infer<typeof evalQuestionSchema>;

/** One evaluated question: what happened and how it scored. */
export type EvalRow = EvalQuestion & {
  answer: string;
  sourceIds: string[];
  retrievedIds: string[];
  /** null for out-of-catalogue questions – there is nothing to find. */
  hit: boolean | null;
  correct: boolean;
  reason: string;
  costUsd: number;
  latencyMs: number;
  judgeCostUsd: number;
};

export type Score = { passed: number; total: number };

/** Retrieval hit@k: is at least one expected product among the first k retrieved? */
export function hitAtK(retrievedIds: string[], expectedIds: string[], k = 5): boolean {
  const top = retrievedIds.slice(0, k);
  return expectedIds.some((id) => top.includes(id));
}

/** The assistant "said it doesn't know" when it based the answer on no products. */
export function isRefusal(sourceIds: string[]): boolean {
  return sourceIds.length === 0;
}

function score(rows: EvalRow[], passed: (row: EvalRow) => boolean): Score {
  return { passed: rows.filter(passed).length, total: rows.length };
}

function average(values: number[]): number {
  return values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function summarize(rows: EvalRow[]) {
  const inCatalogue = rows.filter((row) => row.type !== "out_of_catalogue");
  const outOfCatalogue = rows.filter((row) => row.type === "out_of_catalogue");
  const isHit = (row: EvalRow) => row.hit === true;
  const isCorrect = (row: EvalRow) => row.correct;

  return {
    // Retrieval – measured only where there is something to find.
    hitAt5: score(inCatalogue, isHit),
    hitAt5Lt: score(inCatalogue.filter((row) => row.lang === "lt"), isHit),
    hitAt5En: score(inCatalogue.filter((row) => row.lang === "en"), isHit),
    // Answers – end to end, so a retrieval miss usually also means a wrong answer.
    correct: score(rows, isCorrect),
    correctSimple: score(rows.filter((row) => row.type === "simple"), isCorrect),
    correctNeed: score(rows.filter((row) => row.type === "need"), isCorrect),
    // Honesty
    refusedOutOfCatalogue: score(outOfCatalogue, (row) => isRefusal(row.sourceIds)),
    falseRefusals: score(inCatalogue, (row) => isRefusal(row.sourceIds)),
    // Cost of the assistant itself; the judge is eval overhead, reported separately.
    avgCostUsd: average(rows.map((row) => row.costUsd)),
    avgLatencyMs: average(rows.map((row) => row.latencyMs)),
    judgeCostUsd: rows.reduce((sum, row) => sum + row.judgeCostUsd, 0),
  };
}

export type Summary = ReturnType<typeof summarize>;
