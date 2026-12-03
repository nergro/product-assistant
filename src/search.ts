import { z } from "zod";
import { pool } from "./db";
import { embedOne } from "./embeddings";
import { productSchema, type Product } from "./product";

export type SearchResult = {
  product: Product;
  /** Cosine similarity: 1 = same meaning, 0 = unrelated. Only comparable within one embedding model. */
  score: number;
};

// Rows from the database are external input too. Two type fix-ups:
// pg returns `numeric` (price) as a string to avoid rounding, so coerce it back to a number.
const rowSchema = productSchema.extend({
  price_eur: z.coerce.number().positive(),
  score: z.number(),
});

/** Finds the k products whose meaning is closest to the query (vector search, cosine distance). */
export async function searchProducts(query: string, k = 5): Promise<SearchResult[]> {
  const queryEmbedding = await embedOne(query, "query");

  // <=> is pgvector's cosine distance (0 = same direction). Sorting by distance ascending = most similar first.
  // Postgres compares the query against every row – exact, and instant for 100 products.
  const { rows } = await pool.query(
    `SELECT id, name, category, price_eur, description, specs, stock, coverage_m2_per_unit,
            1 - (embedding <=> $1::vector) AS score
     FROM products
     ORDER BY embedding <=> $1::vector
     LIMIT $2`,
    [JSON.stringify(queryEmbedding), k],
  );

  return rows.map((row) => {
    const { score, ...product } = rowSchema.parse(row);
    return { product, score };
  });
}
