import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { env, priceFor } from "./config";
import { calculateCost } from "./cost";

const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });

export type LlmResult = {
  message: Anthropic.Message;
  costUsd: number;
  latencyMs: number;
};

/**
 * The single entry point for every model call in this project.
 * Takes the normal Messages API params, so later phases can pass tools or structured-output settings,
 * and logs tokens, cost and latency for each call.
 */
export async function callModel(
  params: Anthropic.MessageCreateParamsNonStreaming,
  label = "llm",
): Promise<LlmResult> {
  const started = Date.now();
  const message = await client.messages.create(params);
  const latencyMs = Date.now() - started;

  const { input_tokens, output_tokens } = message.usage;
  const costUsd = calculateCost(message.usage, priceFor(params.model));

  // stderr, not stdout: in Phase 6 the MCP server talks over stdout, and log lines would corrupt it.
  console.error(
    `[${label}] ${params.model} | in ${input_tokens} tok | out ${output_tokens} tok | ` +
      `$${costUsd.toFixed(6)} | ${latencyMs} ms | stop: ${message.stop_reason}`,
  );

  return { message, costUsd, latencyMs };
}

export type StructuredResult<T> = {
  data: T;
  /** Summed over all attempts, including failed ones – retries cost money too. */
  costUsd: number;
  latencyMs: number;
  attempts: number;
};

/**
 * Calls the model with a JSON schema (structured outputs) and returns zod-validated data.
 *
 * Two layers of protection:
 * 1. The API constrains the reply to the JSON Schema made from `schema` (shape, types, enums).
 * 2. zod validates the parsed JSON, including rules the API can't enforce (min/max, lengths).
 * If the reply is cut off or fails validation, the call is retried, up to `maxAttempts` times.
 * API errors (auth, network) are not retried here – the SDK already retries 429/5xx itself.
 */
export async function callStructured<T extends z.ZodType>(
  schema: T,
  params: Anthropic.MessageCreateParamsNonStreaming,
  label: string,
  maxAttempts = 3,
): Promise<StructuredResult<z.infer<T>>> {
  let costUsd = 0;
  let latencyMs = 0;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = await callModel(
      { ...params, output_config: { ...params.output_config, format: zodOutputFormat(schema) } },
      `${label}#${attempt}`,
    );
    costUsd += result.costUsd;
    latencyMs += result.latencyMs;

    const check = validate(schema, result.message);
    if (check.ok) return { data: check.data, costUsd, latencyMs, attempts: attempt };

    console.error(`[${label}#${attempt}] invalid output, ${attempt < maxAttempts ? "retrying" : "giving up"}:\n${check.error}`);
  }

  throw new Error(`[${label}] no valid output after ${maxAttempts} attempts`);
}

function validate<T extends z.ZodType>(
  schema: T,
  message: Anthropic.Message,
): { ok: true; data: z.infer<T> } | { ok: false; error: string } {
  // max_tokens = JSON cut off halfway; refusal = output may not follow the schema.
  if (message.stop_reason !== "end_turn") {
    return { ok: false, error: `stopped early: ${message.stop_reason}` };
  }

  let json: unknown;
  try {
    json = JSON.parse(textOf(message));
  } catch {
    return { ok: false, error: "reply is not valid JSON" };
  }

  const parsed = schema.safeParse(json);
  return parsed.success ? { ok: true, data: parsed.data } : { ok: false, error: z.prettifyError(parsed.error) };
}

/** Joins the text blocks of a response (skips thinking and tool-use blocks). */
export function textOf(message: Anthropic.Message): string {
  return message.content
    .filter((block) => block.type === "text")
    .map((block) => block.text)
    .join("");
}
