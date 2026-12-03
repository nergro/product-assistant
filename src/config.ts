import { z } from "zod";
import type { Price } from "./cost";

// Validate environment variables once, at startup, so a missing key fails loudly here
// instead of as a confusing error deep inside an API call.
const envSchema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1, "Set ANTHROPIC_API_KEY in .env"),
  CHEAP_MODEL: z.string().min(1),
  MAIN_MODEL: z.string().min(1),
  DATABASE_URL: z.url(),
  OLLAMA_URL: z.url(),
  EMBEDDING_MODEL: z.string().min(1),
  // vector = search by meaning only; hybrid = meaning + keywords, merged with reciprocal rank fusion
  SEARCH_MODE: z.enum(["vector", "hybrid"]),
});

export const env = envSchema.parse(process.env);

export const models = {
  /** Data generation, extraction, eval judging. */
  cheap: env.CHEAP_MODEL,
  /** RAG answers and the agent. */
  main: env.MAIN_MODEL,
};

// Prices from Anthropic's pricing page, USD per 1M tokens.
// When you change a model in .env, add its price here.
const PRICES: Record<string, Price> = {
  "claude-haiku-5-5": { inputPer1M: 0.1, outputPer1M: 0.5 },
  "claude-sonnet-5-5": { inputPer1M: 2, outputPer1M: 10 },
};

export function priceFor(model: string): Price {
  const price = PRICES[model];
  if (!price) throw new Error(`No price for model "${model}" – add it to PRICES in src/config.ts`);
  return price;
}

// Fail at startup, not after the first paid call.
Object.values(models).forEach(priceFor);
