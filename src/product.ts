import { z } from "zod";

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

// Specs are a list of name/value pairs, not an object with free keys:
// structured outputs require `additionalProperties: false`, so a free-form key-value map isn't allowed.
const specSchema = z.object({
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
