// Phase 3: ask the product assistant a question (RAG).
// Usage: npm run ask "Kuo nudažyti medinę terasą?"
import { pool } from "../src/db";
import { answer } from "../src/rag";
import { textFromArgs } from "./cli";

const question = textFromArgs('npm run ask "your question"');

try {
  const result = await answer(question);

  console.log(`\n${result.answer}\n`);
  console.log(`Sources:    ${result.sourceIds.length > 0 ? result.sourceIds.join(", ") : "none"}`);
  console.log(`Confidence: ${result.confidence}`);
  console.log(`Retrieved:  ${result.retrievedIds.join(", ")}`);
  console.log(`Cost:       $${result.costUsd.toFixed(6)} | ${result.latencyMs} ms`);
} finally {
  await pool.end();
}
