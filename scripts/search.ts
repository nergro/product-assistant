// Phase 2: vector search from the command line.
// Usage: npm run search "kuo nudažyti medinę terasą?"
import { z } from "zod";
import { pool } from "../src/db";
import { searchProducts } from "../src/search";

const parsed = z.string().trim().min(1).safeParse(process.argv.slice(2).join(" "));
if (!parsed.success) {
  console.error('Usage: npm run search "your question"');
  process.exit(1);
}
const query = parsed.data;

try {
  const results = await searchProducts(query);

  console.log(`\nTop ${results.length} for "${query}" (score = cosine similarity, higher is closer)\n`);
  results.forEach(({ product, score }, i) => {
    const stock = product.stock > 0 ? `${product.stock} vnt.` : "nėra sandėlyje";
    console.log(`${i + 1}. [${score.toFixed(3)}] ${product.name}`);
    console.log(`   ${product.id} | ${product.category} | €${product.price_eur.toFixed(2)} | ${stock}`);
    console.log(`   ${product.description.slice(0, 110)}…\n`);
  });
} finally {
  await pool.end();
}
