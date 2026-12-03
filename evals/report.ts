// Turns an eval run into a markdown report. Pure functions – no I/O.
import type { EvalRow, Score, Summary } from "./scoring";

export type RunInfo = {
  label: string;
  date: string;
  answerModel: string;
  judgeModel: string;
  embeddingModel: string;
  searchMode: string;
};

export function formatScore(score: Score): string {
  const percent = score.total === 0 ? 0 : Math.round((100 * score.passed) / score.total);
  return `${score.passed}/${score.total} (${percent}%)`;
}

/** Makes text safe inside a markdown table cell: no pipes breaking columns, no line breaks. */
export function cell(text: string): string {
  return text.replaceAll("|", "\\|").replaceAll(/\s*\n\s*/g, " ");
}

export function renderSummaryTable(summary: Summary): string {
  const rows: [string, string][] = [
    ["Retrieval hit@5", formatScore(summary.hitAt5)],
    ["hit@5 – Lithuanian questions", formatScore(summary.hitAt5Lt)],
    ["hit@5 – English questions", formatScore(summary.hitAt5En)],
    ["Correct answers", formatScore(summary.correct)],
    ["Correct – simple", formatScore(summary.correctSimple)],
    ["Correct – by need", formatScore(summary.correctNeed)],
    ["Out-of-catalogue refused", formatScore(summary.refusedOutOfCatalogue)],
    ['False "don\'t know"', formatScore(summary.falseRefusals)],
    ["Avg cost per question", `$${summary.avgCostUsd.toFixed(5)}`],
    ["Avg latency per question", `${Math.round(summary.avgLatencyMs)} ms`],
    ["Judge cost (whole run)", `$${summary.judgeCostUsd.toFixed(4)}`],
  ];
  return ["| Metric | Result |", "|---|---|", ...rows.map(([metric, result]) => `| ${metric} | ${result} |`)].join("\n");
}

export function renderReport(info: RunInfo, summary: Summary, rows: EvalRow[]): string {
  const mark = (value: boolean | null) => (value === null ? "–" : value ? "✓" : "✗");

  const questionTable = [
    "| Id | Type | Lang | hit@5 | Correct | Question | Sources | Judge's reason |",
    "|---|---|---|---|---|---|---|---|",
    ...rows.map((row) =>
      [
        row.id,
        row.type,
        row.lang,
        mark(row.hit),
        mark(row.correct),
        cell(row.question),
        row.sourceIds.join(", ") || "none",
        cell(row.reason),
      ].join(" | "),
    ).map((line) => `| ${line} |`),
  ].join("\n");

  const answers = rows
    .map((row) => `**${row.id}** ${row.question}\n> ${row.answer.replaceAll("\n", "\n> ")}\n\nRetrieved: ${row.retrievedIds.join(", ")}`)
    .join("\n\n");

  return `# Eval run: ${info.label}

- Date: ${info.date}
- Answer model: ${info.answerModel}
- Judge model: ${info.judgeModel}
- Embedding model: ${info.embeddingModel}
- Search mode: ${info.searchMode}
- Questions: ${rows.length}

## Summary

${renderSummaryTable(summary)}

## Per question

${questionTable}

## Answers

${answers}
`;
}
