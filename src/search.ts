import { z } from "zod";
import { env } from "./config";
import { pool } from "./db";
import { embeddingModelInfo, embedOne } from "./embeddings";
import { productSchema, type Product } from "./product";
import { reciprocalRankFusion } from "./rrf";

export type SearchResult = {
  product: Product;
  /**
   * Higher = better match. In "vector" mode it's cosine similarity (1 = same meaning);
   * in "hybrid" mode it's the fused RRF score. Only comparable within one mode and model.
   */
  score: number;
};

/** How many candidates each method contributes before hybrid fusion picks the final top k. */
const HYBRID_CANDIDATES = 20;

const PRODUCT_COLUMNS = "id, name, category, price_eur, description, specs, stock, coverage_m2_per_unit";

// Rows from the database are external input too. Two type fix-ups:
// pg returns `numeric` (price) as a string to avoid rounding, so coerce it back to a number.
const rowSchema = productSchema.extend({
  price_eur: z.coerce.number().positive(),
  score: z.coerce.number(),
});

function toResults(rows: unknown[]): SearchResult[] {
  return rows.map((row) => {
    const { score, ...product } = rowSchema.parse(row);
    return { product, score };
  });
}

/** Search by meaning: the products whose embedding is closest to the query's (cosine distance). */
async function vectorSearch(query: string, limit: number): Promise<SearchResult[]> {
  const queryEmbedding = await embedOne(query, "query");
  // Compare against the column filled by the same model – vectors from different models aren't comparable.
  // The column name comes from our own constant, not from user input, so it's safe in the SQL text.
  const { column } = embeddingModelInfo(env.EMBEDDING_MODEL);

  // <=> is pgvector's cosine distance (0 = same direction). Sorting by distance ascending = most similar first.
  // Postgres compares the query against every row – exact, and instant for 100 products.
  const { rows } = await pool.query(
    `SELECT ${PRODUCT_COLUMNS}, 1 - (${column} <=> $1::vector) AS score
     FROM products
     ORDER BY ${column} <=> $1::vector
     LIMIT $2`,
    [JSON.stringify(queryEmbedding), limit],
  );
  return toResults(rows);
}

/**
 * Search by words: Postgres full-text search with the Lithuanian stemmer ("vonios", "vonioms" → "von").
 * Good at exact words and codes (C16, PTFE) that embeddings blur; blind to meaning and other languages.
 */
async function keywordSearch(query: string, limit: number): Promise<SearchResult[]> {
  // plainto_tsquery turns the question into stemmed words joined by AND (&). A product would then need
  // every word, including "kiek" or "reikia" – so we swap AND for OR (|) and let ts_rank_cd reward
  // products that match more of the words.
  // The tsvector is computed per query; at 100 rows that's instant. At scale you'd store it in a
  // generated column with a GIN index.
  const { rows } = await pool.query(
    `WITH q AS (SELECT replace(plainto_tsquery('lithuanian', $1)::text, '&', '|')::tsquery AS query)
     SELECT ${PRODUCT_COLUMNS}, ts_rank_cd(to_tsvector('lithuanian', content), q.query) AS score
     FROM products, q
     WHERE to_tsvector('lithuanian', content) @@ q.query
     ORDER BY score DESC
     LIMIT $2`,
    [query, limit],
  );
  return toResults(rows);
}

/** Finds the k products that best match the query, using the search mode set in .env (SEARCH_MODE). */
export async function searchProducts(query: string, k = 5): Promise<SearchResult[]> {
  if (env.SEARCH_MODE === "vector") return vectorSearch(query, k);

  // Hybrid: run both searches, then merge their rankings with reciprocal rank fusion.
  const [byMeaning, byWords] = await Promise.all([
    vectorSearch(query, HYBRID_CANDIDATES),
    keywordSearch(query, HYBRID_CANDIDATES),
  ]);
  const products = new Map([...byMeaning, ...byWords].map((result) => [result.product.id, result.product]));

  return reciprocalRankFusion([byMeaning, byWords].map((results) => results.map((result) => result.product.id)))
    .slice(0, k)
    .map(({ id, score }) => ({ product: products.get(id)!, score }));
}
