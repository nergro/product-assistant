import { readFile } from "node:fs/promises";
import { z } from "zod";

export const CATALOGUE_FILE = "data/products.json";

export const CATEGORIES = [
  "paint",
  "tiles",
  "tools",
  "plumbing",
  "electrical",
  "garden",
  "insulation",
  "fasteners",
] as const;

export type Category = (typeof CATEGORIES)[number];

/** Lithuanian names, used in prompts and (later) in the text we embed. */
export const CATEGORY_LABELS_LT: Record<Category, string> = {
  paint: "Dažai ir lakai",
  tiles: "Plytelės ir jų klijai",
  tools: "Įrankiai",
  plumbing: "Santechnika",
  electrical: "Elektros prekės",
  garden: "Sodas",
  insulation: "Šiltinimas ir izoliacija",
  fasteners: "Tvirtinimo detalės",
};

/**
 * What belongs in each category. One shared definition: the generator uses it to decide what to create,
 * the extractor uses it to pick a category – so both put e.g. sanitary silicone in the same place.
 */
export const CATEGORY_CONTENTS: Record<Category, string> = {
  paint: "interior and exterior wall paint, primers, wood stains and terrace oils, varnish, metal paint, ceiling paint",
  tiles: "floor and wall tiles, tile adhesive, grout, waterproofing membrane for bathrooms, tile spacers",
  tools: "drills, screwdrivers, paint rollers and brushes, tile cutters, spirit levels, trowels, measuring tapes",
  plumbing: "taps, shower sets, pipes and fittings, siphons, sanitary silicone sealant, PTFE tape",
  electrical: "cables, sockets, switches, LED bulbs, extension cords, circuit breakers, junction boxes",
  garden: "garden hoses, lawn seed, fertiliser, garden tools, plant pots, garden lighting",
  insulation: "mineral wool rolls, EPS/XPS boards, vapour barrier film, polyurethane foam, acoustic insulation",
  fasteners: "wood screws, drywall screws, wall plugs, anchors, nails, construction adhesive",
};

// Specs are a list of name/value pairs, not an object with free keys:
// structured outputs require `additionalProperties: false`, so a free-form key-value map isn't allowed.
export const specSchema = z.object({
  name: z.string().min(1),
  value: z.string().min(1),
});

/**
 * A product as the model generates it. The id is added by our code, not the model,
 * so ids are guaranteed unique across batches.
 *
 * Some rules here (positive price, minimum lengths) can't be sent to the API as part of the
 * JSON Schema – the SDK strips them – so zod checks them after the response arrives.
 */
export const productDraftSchema = z.object({
  name: z.string().min(3),
  category: z.enum(CATEGORIES),
  price_eur: z.number().positive(),
  description: z.string().min(80),
  specs: z.array(specSchema).min(2),
  stock: z.number().int().min(0),
  // m² that ONE sale unit covers (one can, one box, one roll, one bag). null when area doesn't apply.
  coverage_m2_per_unit: z.number().positive().nullable(),
});

/** A product in the catalogue (data/products.json): the draft plus an id assigned by our code. */
export const productSchema = productDraftSchema.extend({
  id: z.string(),
});

export type Product = z.infer<typeof productSchema>;

/** Reads and validates the generated catalogue file – it's input from outside the code, so it's checked first. */
export async function readCatalogue(): Promise<Product[]> {
  return z.array(productSchema).parse(JSON.parse(await readFile(CATALOGUE_FILE, "utf8")));
}

/**
 * The text we embed for a product: everything that describes what it is and what it's for.
 * Labelled lines in Lithuanian, so the embedding model sees the same language as the questions.
 * Price, stock and id are left out on purpose: numbers and codes carry little meaning for an embedding model.
 */
export function buildContent(product: Product): string {
  const specs = product.specs.map((spec) => `${spec.name}: ${spec.value}`).join("; ");
  return [
    `Prekė: ${product.name}`,
    `Kategorija: ${CATEGORY_LABELS_LT[product.category]}`,
    `Aprašymas: ${product.description}`,
    `Savybės: ${specs}`,
  ].join("\n");
}

/** Stock as a customer would read it. */
export function stockLabel(stock: number): string {
  return stock > 0 ? `${stock} vnt.` : "nėra sandėlyje";
}

/**
 * A product as the model sees it in a prompt: the embedded text plus the facts a customer asks about
 * (price, stock, coverage), wrapped in a tag that carries the id the model must cite.
 */
export function formatForPrompt(product: Product): string {
  const lines = [buildContent(product), `Kaina: ${product.price_eur.toFixed(2)} €`, `Sandėlyje: ${stockLabel(product.stock)}`];
  if (product.coverage_m2_per_unit !== null) {
    lines.push(`Vienas vienetas padengia: ${product.coverage_m2_per_unit} m²`);
  }
  return `<product id="${product.id}">\n${lines.join("\n")}\n</product>`;
}
