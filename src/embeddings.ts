import { z } from "zod";
import { env } from "./config";

/**
 * What the text is: a stored product ("document") or a user's question ("query").
 * Some embedding models are trained to expect a different prefix for each, so a short question
 * and a long product description land close together when they match.
 */
export type EmbedKind = "query" | "document";

// nomic-embed-text was trained with these prefixes and works noticeably worse without them.
// Models not listed here (e.g. bge-m3) take the text as-is.
const PREFIXES: Record<string, Record<EmbedKind, string>> = {
  "nomic-embed-text": { query: "search_query: ", document: "search_document: " },
};

// Ollama's response is external input, so we validate it like any other.
const embedResponseSchema = z.object({
  embeddings: z.array(z.array(z.number()).min(1)),
});

/** Turns texts into vectors with the local Ollama model. One request for all texts. */
export async function embed(texts: string[], kind: EmbedKind): Promise<number[][]> {
  const prefix = PREFIXES[env.EMBEDDING_MODEL]?.[kind] ?? "";

  const response = await fetch(`${env.OLLAMA_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: env.EMBEDDING_MODEL, input: texts.map((text) => prefix + text) }),
  });
  if (!response.ok) {
    throw new Error(`Ollama returned ${response.status}: ${await response.text()}`);
  }

  const { embeddings } = embedResponseSchema.parse(await response.json());
  if (embeddings.length !== texts.length) {
    throw new Error(`Asked Ollama for ${texts.length} embeddings, got ${embeddings.length}`);
  }
  return embeddings;
}

/** Convenience for a single text, e.g. a search question. */
export async function embedOne(text: string, kind: EmbedKind): Promise<number[]> {
  const [embedding] = await embed([text], kind);
  if (!embedding) throw new Error("Ollama returned no embedding");
  return embedding;
}
