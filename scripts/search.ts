// Phase 2: vector search from the command line.
// Usage: npm run search "kuo nudažyti medinę terasą?"
import { env } from "../src/config";
import { pool } from "../src/db";
import { stockLabel } from "../src/product";
import { searchProducts } from "../src/search";
import { textFromArgs } from "./cli";

const query = textFromArgs('npm run search "your question"');

try {
  const results = await searchProducts(query);

  console.log(`\nTop ${results.length} for "${query}" (${env.SEARCH_MODE} search, higher score = closer)\n`);
  results.forEach(({ product, score }, i) => {
    console.log(`${i + 1}. [${score.toFixed(3)}] ${product.name}`);
    console.log(`   ${product.id} | ${product.category} | €${product.price_eur.toFixed(2)} | ${stockLabel(product.stock)}`);
    console.log(`   ${product.description.slice(0, 110)}…\n`);
  });
} finally {
  await pool.end();
}
