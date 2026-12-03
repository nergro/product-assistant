import pg from "pg";
import { env } from "./config";

/** A pool reuses a few open connections instead of opening a new one for every query. */
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL });

/** Creates the pgvector extension and the products table if they don't exist yet. Safe to run repeatedly. */
export async function initSchema(): Promise<void> {
  await pool.query("CREATE EXTENSION IF NOT EXISTS vector");

  // The product fields from data/products.json, plus:
  // - content:   the text we embed (name + category + description + specs), kept for debugging and later hybrid search
  // - embedding: its vector from nomic-embed-text, which always has 768 numbers
  // No vector index: with 100 rows, comparing against every row is instant and exact.
  // An index (HNSW) only pays off at tens of thousands of rows, and it trades a little accuracy for speed.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      id                    text PRIMARY KEY,
      name                  text NOT NULL,
      category              text NOT NULL,
      price_eur             numeric(10, 2) NOT NULL,
      description           text NOT NULL,
      specs                 jsonb NOT NULL,
      stock                 integer NOT NULL,
      coverage_m2_per_unit  double precision,
      content               text NOT NULL,
      embedding             vector(768) NOT NULL
    )
  `);

  // Phase 4 experiment: a second vector column for bge-m3 (1024 numbers).
  // ADD COLUMN IF NOT EXISTS also upgrades a table created before this column existed.
  // Nullable, because adding a NOT NULL column to a table that already has rows would fail;
  // ingest fills it for every product anyway.
  await pool.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS embedding_m3 vector(1024)");
}
