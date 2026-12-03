import { z } from "zod";
import { env } from "./config";

/**
 * What the text is: a stored product ("document") or a user's question ("query").
 * Some embedding models are trained to expect a different prefix for each, so a short question
 * and a long product description land close together when they match.
 */
export type EmbedKind = "query" | "document";

type EmbeddingModelInfo = {
  /** The products column that stores this model's vectors. */
  column: string;
  dimensions: number;
  prefixes: Record<EmbedKind, string>;
};

/**
 * Every embedding model we support. Ingest fills a column for each one;
 * search uses the column of the model chosen in .env (EMBEDDING_MODEL).
 */
export const EMBEDDING_MODELS: Record<string, EmbeddingModelInfo> = {
  // English-focused. Trained with these prefixes and works noticeably worse without them.
  "nomic-embed-text": {
    column: "embedding",
    dimensions: 768,
    prefixes: { query: "search_query: ", document: "search_document: " },
  },
  // Multilingual (100+ languages, Lithuanian included). Takes text as-is.
  "bge-m3": {
    column: "embedding_m3",
    dimensions: 1024,
    prefixes: { query: "", document: "" },
  },
};

export function embeddingModelInfo(model: string): EmbeddingModelInfo {
  const info = EMBEDDING_MODELS[model];
  if (!info) throw new Error(`Unknown embedding model "${model}" – add it to EMBEDDING_MODELS in src/embeddings.ts`);
  return info;
}

// Ollama's response is external input, so we validate it like any other.
const embedResponseSchema = z.object({
  embeddings: z.array(z.array(z.number()).min(1)),
});

/** Turns texts into vectors with a local Ollama model (default: the one in .env). One request for all texts. */
export async function embed(texts: string[], kind: EmbedKind, model = env.EMBEDDING_MODEL): Promise<number[][]> {
  const { prefixes, dimensions } = embeddingModelInfo(model);

  const response = await fetch(`${env.OLLAMA_URL}/api/embed`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model, input: texts.map((text) => prefixes[kind] + text) }),
  });
  if (!response.ok) {
    throw new Error(`Ollama returned ${response.status}: ${await response.text()}`);
  }

  const { embeddings } = embedResponseSchema.parse(await response.json());
  if (embeddings.length !== texts.length) {
    throw new Error(`Asked Ollama for ${texts.length} embeddings, got ${embeddings.length}`);
  }
  if (embeddings.some((vector) => vector.length !== dimensions)) {
    throw new Error(`${model} returned vectors that are not ${dimensions} numbers long`);
  }
  return embeddings;
}

/** Convenience for a single text, e.g. a search question. */
export async function embedOne(text: string, kind: EmbedKind): Promise<number[]> {
  const [embedding] = await embed([text], kind);
  if (!embedding) throw new Error("Ollama returned no embedding");
  return embedding;
}
