// Phase 1: generate the product catalogue with the cheap model and save it to data/products.json.
// Usage: npm run generate
import { mkdir, writeFile } from "node:fs/promises";
import { z } from "zod";
import { models } from "../src/config";
import { callStructured } from "../src/llm";
import { CATEGORIES, CATEGORY_LABELS_LT, productDraftSchema, type Category, type Product } from "../src/product";

const TOTAL_PRODUCTS = 100;
const OUTPUT_FILE = "data/products.json";
const EXTRA_PER_BATCH = 3;

// What each category should contain, so the catalogue covers the questions we'll ask in evals.
const CATEGORY_HINTS: Record<Category, string> = {
  paint: "interior and exterior wall paint, primers, wood stains and terrace oils, varnish, metal paint, ceiling paint",
  tiles: "floor and wall tiles, tile adhesive, grout, waterproofing membrane for bathrooms, tile spacers",
  tools: "drills, screwdrivers, paint rollers and brushes, tile cutters, spirit levels, trowels, measuring tapes",
  plumbing: "taps, shower sets, pipes and fittings, siphons, sanitary silicone sealant, PTFE tape",
  electrical: "cables, sockets, switches, LED bulbs, extension cords, circuit breakers, junction boxes",
  garden: "garden hoses, lawn seed, fertiliser, garden tools, plant pots, garden lighting",
  insulation: "mineral wool rolls, EPS/XPS boards, vapour barrier film, polyurethane foam, acoustic insulation",
  fasteners: "wood screws, drywall screws, wall plugs, anchors, nails, construction adhesive",
};

const SYSTEM_PROMPT = `You create realistic catalogue data for a Lithuanian home-improvement store.
Rules:
- Write every product name, description, spec name and spec value in Lithuanian. No English words.
- Name: brand-like name + product type + package size, e.g. "Vidaus dažai Sienų Balta 10 l".
- Description: 3–5 sentences – what it is, where to use it, its key properties.
- Specs: 3–6 pairs with units (e.g. "Sąnaudos": "10 m²/l", "Talpa": "10 l").
- Price in EUR, realistic for Lithuania, for one sale unit.
- Stock: 0–200 units; make about one product in ten out of stock (0).
- coverage_m2_per_unit: how many m² ONE sale unit covers (one can, box, roll or bag).
  It must agree with the specs (10 l can × 10 m²/l = 100). Use null when area makes no sense (tools, screws, cables).
- Every product must be different. No duplicates.`;

/** Splits the total across categories as evenly as possible: 100 / 8 → four of 13, four of 12. */
function batchSizes(total: number, categories: readonly Category[]): Map<Category, number> {
  const base = Math.floor(total / categories.length);
  const extra = total % categories.length;
  return new Map(categories.map((category, i) => [category, base + (i < extra ? 1 : 0)]));
}

async function generateBatch(category: Category, count: number) {
  // A schema per batch: the category must be exactly this one, and there must be at least `count` products.
  // The API enforces the category; zod checks the count (the API ignores array-length rules).
  const batchSchema = z.object({
    products: z.array(productDraftSchema.extend({ category: z.literal(category) })).min(count),
  });

  // The model can't count exactly (it often returns one or two fewer or more than asked).
  // Asking for a few extra and keeping the first `count` is cheaper than retrying until it gets it exactly right.
  const result = await callStructured(
    batchSchema,
    {
      model: models.cheap,
      max_tokens: 16000,
      system: SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content:
            `Generate ${count + EXTRA_PER_BATCH} products for category "${category}" (${CATEGORY_LABELS_LT[category]}).\n` +
            `Include a mix of: ${CATEGORY_HINTS[category]}.`,
        },
      ],
      output_config: { effort: "low" },
    },
    `generate:${category}`,
  );

  return { products: result.data.products.slice(0, count), costUsd: result.costUsd };
}

const catalogue: Product[] = [];
let totalCost = 0;

// One category at a time: slower than running them in parallel, but gentle on rate limits and easy to follow in the logs.
for (const [category, count] of batchSizes(TOTAL_PRODUCTS, CATEGORIES)) {
  const { products, costUsd } = await generateBatch(category, count);
  totalCost += costUsd;

  products.forEach((draft, i) => {
    catalogue.push({ id: `${category}-${String(i + 1).padStart(3, "0")}`, ...draft });
  });
}

await mkdir("data", { recursive: true });
await writeFile(OUTPUT_FILE, JSON.stringify(catalogue, null, 2) + "\n");

console.error(`\nSaved ${catalogue.length} products to ${OUTPUT_FILE}. Total cost: $${totalCost.toFixed(4)}`);
