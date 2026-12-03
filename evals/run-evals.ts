// Phase 4: run the 30 eval questions through the RAG pipeline, score them and save a report.
// Usage: npm run evals -- <label>      e.g. npm run evals -- baseline
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { z } from "zod";
import { env, models } from "../src/config";
import { pool } from "../src/db";
import { readCatalogue } from "../src/product";
import { answer } from "../src/rag";
import { judgeAnswer } from "./judge";
import { renderReport, renderSummaryTable } from "./report";
import { evalQuestionSchema, hitAtK, isRefusal, summarize, type EvalRow } from "./scoring";

const QUESTIONS_FILE = "evals/questions.json";
const RESULTS_DIR = "evals/results";

// The label becomes part of a file name, so allow only safe characters.
const label = z
  .string()
  .regex(/^[a-z0-9-]+$/, "Label: lowercase letters, digits and dashes, e.g. npm run evals -- baseline")
  .parse(process.argv[2] ?? "run");

const questions = z.array(evalQuestionSchema).parse(JSON.parse(await readFile(QUESTIONS_FILE, "utf8")));
const catalogue = new Map((await readCatalogue()).map((product) => [product.id, product]));

// Catch typos in the question file before spending money on a run.
for (const question of questions) {
  const unknown = question.expectedProductIds.filter((id) => !catalogue.has(id));
  if (unknown.length > 0) throw new Error(`${question.id}: unknown product ids ${unknown.join(", ")}`);
}

const rows: EvalRow[] = [];

// One question at a time: slower, but latency numbers aren't distorted by requests competing with each other.
try {
  for (const question of questions) {
    const result = await answer(question.question);
    const outOfCatalogue = question.type === "out_of_catalogue";

    // Out-of-catalogue answers are scored by code: correct means the assistant cited nothing.
    // Everything else goes to the LLM judge.
    const verdict = outOfCatalogue
      ? {
          correct: isRefusal(result.sourceIds),
          reason: isRefusal(result.sourceIds) ? "Refused, as expected." : `Cited ${result.sourceIds.join(", ")} instead of refusing.`,
          costUsd: 0,
        }
      : await judgeAnswer({
          question: question.question,
          answer: result.answer,
          mustMention: question.mustMention,
          referenceProducts: question.expectedProductIds.map((id) => catalogue.get(id)!),
        });

    const row: EvalRow = {
      ...question,
      answer: result.answer,
      sourceIds: result.sourceIds,
      retrievedIds: result.retrievedIds,
      hit: outOfCatalogue ? null : hitAtK(result.retrievedIds, question.expectedProductIds),
      correct: verdict.correct,
      reason: verdict.reason,
      costUsd: result.costUsd,
      latencyMs: result.latencyMs,
      judgeCostUsd: verdict.costUsd,
    };
    rows.push(row);

    const hit = row.hit === null ? "  -  " : row.hit ? "hit  " : "MISS ";
    console.log(`${row.id} ${hit} ${row.correct ? "✓" : "✗"}  ${row.question}`);
    if (!row.correct) console.log(`         ${row.reason}`);
  }
} finally {
  await pool.end();
}

const summary = summarize(rows);
const date = new Date().toISOString().slice(0, 10);
const reportFile = `${RESULTS_DIR}/${date}-${label}.md`;

const report = renderReport(
  {
    label,
    date,
    answerModel: models.main,
    judgeModel: models.cheap,
    embeddingModel: env.EMBEDDING_MODEL,
    searchMode: env.SEARCH_MODE,
  },
  summary,
  rows,
);
await mkdir(RESULTS_DIR, { recursive: true });
await writeFile(reportFile, report);

console.log(`\n${renderSummaryTable(summary)}\n\nReport saved to ${reportFile}`);
