// LLM-as-judge: the cheap model grades an answer against the catalogue's ground truth.
import { z } from "zod";
import { models } from "../src/config";
import { callStructured } from "../src/llm";
import { formatForPrompt, type Product } from "../src/product";

// Reason comes before the verdict on purpose: the model writes its justification first,
// so the verdict follows from it instead of being rationalised afterwards.
const verdictSchema = z.object({
  reason: z.string().min(1),
  correct: z.boolean(),
});

export type Verdict = z.infer<typeof verdictSchema> & { costUsd: number };

const SYSTEM_PROMPT = `You grade answers from a home-improvement store's product assistant.

You get the customer's question, the reference products from the catalogue (the ground truth),
the key facts a correct answer must contain, and the assistant's answer.

The answer is CORRECT only if all of these hold:
- It contains every key fact. Wording, language and number format may differ ("31,50 €" = "31.50 €").
- It recommends at least one of the reference products.
- Nothing it says about a reference product contradicts the catalogue (price, stock, properties).
Recommending extra products as well is fine.

The answer is INCORRECT if it says it doesn't know, misses a key fact, or states something false.

Write the reason first, in English, in 1–2 sentences. Then give the verdict.`;

export async function judgeAnswer(input: {
  question: string;
  answer: string;
  mustMention: string[];
  referenceProducts: Product[];
}): Promise<Verdict> {
  const userMessage = [
    `<question>\n${input.question}\n</question>`,
    `<reference_products>\n${input.referenceProducts.map(formatForPrompt).join("\n\n")}\n</reference_products>`,
    `<key_facts>\n${input.mustMention.map((fact) => `- ${fact}`).join("\n")}\n</key_facts>`,
    `<answer>\n${input.answer}\n</answer>`,
  ].join("\n\n");

  const { data, costUsd } = await callStructured(
    verdictSchema,
    {
      model: models.cheap,
      max_tokens: 2000,
      system: SYSTEM_PROMPT,
      messages: [{ role: "user", content: userMessage }],
      output_config: { effort: "low" },
    },
    "judge",
  );
  return { ...data, costUsd };
}
