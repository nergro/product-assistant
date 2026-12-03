// Phase 2: load data/products.json into Postgres with an embedding per product.
// Re-runnable: it replaces everything in the table each time.
// Usage: npm run ingest
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { initSchema, pool } from "../src/db";
import { embed } from "../src/embeddings";
import { buildContent, productSchema } from "../src/product";

const INPUT_FILE = "data/products.json";

// The file is input from outside this script, so validate it before trusting it.
const products = z.array(productSchema).parse(JSON.parse(await readFile(INPUT_FILE, "utf8")));
const contents = products.map(buildContent);

// Embed first, before touching the database: this is the slow part,
// and we don't want to hold the table locked while Ollama works.
const started = Date.now();
const embeddings = await embed(contents, "document");
console.error(`Embedded ${products.length} products in ${Date.now() - started} ms`);

await initSchema();

// One transaction: other readers see either the old catalogue or the new one, never a half-empty table.
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("TRUNCATE products");

  for (const [i, product] of products.entries()) {
    await client.query(
      `INSERT INTO products
         (id, name, category, price_eur, description, specs, stock, coverage_m2_per_unit, content, embedding)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        product.id,
        product.name,
        product.category,
        product.price_eur,
        product.description,
        // pg would turn a JS array into a Postgres array, not JSON – so stringify it for the jsonb column.
        JSON.stringify(product.specs),
        product.stock,
        product.coverage_m2_per_unit,
        contents[i],
        // pgvector accepts the text form "[0.1,0.2,...]", which is exactly what JSON.stringify produces.
        JSON.stringify(embeddings[i]),
      ],
    );
  }

  await client.query("COMMIT");
  console.error(`Inserted ${products.length} products into Postgres`);
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
