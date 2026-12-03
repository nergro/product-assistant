import type Anthropic from "@anthropic-ai/sdk";

/** USD per 1 million tokens. Output tokens cost more because each one is generated step by step. */
export type Price = { inputPer1M: number; outputPer1M: number };

export type TokenUsage = Pick<Anthropic.Usage, "input_tokens" | "output_tokens">;

/** Cost of one call in USD. */
export function calculateCost(usage: TokenUsage, price: Price): number {
  return (usage.input_tokens * price.inputPer1M + usage.output_tokens * price.outputPer1M) / 1_000_000;
}
