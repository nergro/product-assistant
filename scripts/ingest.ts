// Phase 2: load data/products.json into Postgres with an embedding per product.
// Re-runnable: it replaces everything in the table each time.
// Usage: npm run ingest
import { initSchema, pool } from "../src/db";
import { EMBEDDING_MODELS, embed } from "../src/embeddings";
import { buildContent, readCatalogue } from "../src/product";

const products = await readCatalogue();
const contents = products.map(buildContent);

// Embed first, before touching the database: this is the slow part,
// and we don't want to hold the table locked while Ollama works.
// Every supported model gets its own column, so switching EMBEDDING_MODEL in .env needs no re-ingest.
const vectorColumns: { column: string; vectors: number[][] }[] = [];
for (const [model, { column }] of Object.entries(EMBEDDING_MODELS)) {
  const started = Date.now();
  vectorColumns.push({ column, vectors: await embed(contents, "document", model) });
  console.error(`Embedded ${products.length} products with ${model} in ${Date.now() - started} ms`);
}

await initSchema();

// One transaction: other readers see either the old catalogue or the new one, never a half-empty table.
const client = await pool.connect();
try {
  await client.query("BEGIN");
  await client.query("TRUNCATE products");

  for (const [i, product] of products.entries()) {
    await client.query(
      // The vector column names come from our own EMBEDDING_MODELS constant, never from user input,
      // so putting them into the SQL text is safe. The values still go in as $n parameters.
      `INSERT INTO products
         (id, name, category, price_eur, description, specs, stock, coverage_m2_per_unit, content,
          ${vectorColumns.map((v) => v.column).join(", ")})
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9,
          ${vectorColumns.map((_, j) => `$${10 + j}`).join(", ")})`,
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
        ...vectorColumns.map((v) => JSON.stringify(v.vectors[i])),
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
