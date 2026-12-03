// Phase 1: try extractProduct on messy supplier text.
// Usage: npm run extract               → runs the 5 test inputs below
//        npm run extract -- "any text" → extracts from your own text
import { extractProduct, type ExtractedProduct } from "../src/extract";

type TestInput = {
  label: string;
  text: string;
  /** Fields the text does not contain – the model must return null for them, not invent values. */
  mustBeNull: (keyof ExtractedProduct)[];
};

const TEST_INPUTS: TestInput[] = [
  {
    label: "Lithuanian supplier email",
    text: `Sveiki,
siunčiam info apie naują prekę jūsų katalogui: Spalvita fasado dažai, balti, 9L kibiras.
Sąnaudos apie 8 m2/l, atsparūs UV ir lietui, džiūsta 2 val. Kaina jums 54,90 eur už kibirą.
Pirmoj siuntoj bus 30 vnt.
Pagarbiai, Tomas`,
    mustBeNull: [],
  },
  {
    label: "Invoice line with abbreviations",
    text: "ART 44712 | Plyt.klijai FLEX C2TE 25kg | sąn. 5kg/m2 | 40 vnt | 13,49 EUR/vnt",
    mustBeNull: [],
  },
  {
    label: "Missing price",
    text: `Labas, turim naujų sanitarinio silikono tūbelių – skaidrus, 280ml, atsparus pelėsiui, tinka vonioms ir virtuvėms.
Kainą atsiųsiu vėliau, dar derinam su gamykla. Galim pristatyti 120 vnt.`,
    mustBeNull: ["price_eur", "coverage_m2_per_unit"],
  },
  {
    label: "English email",
    text: `Hi team,
new item for your catalogue: PowerGrip cordless drill 18V, comes with 2x 2.0Ah batteries and a charger.
13mm keyless chuck, max torque 50Nm, 2-speed gearbox. Unit price €89.00. We have 25 units ready to ship.
Best, Anna`,
    mustBeNull: ["coverage_m2_per_unit"],
  },
  {
    label: "Minimal note, almost no data",
    text: "min. vata 100mm rul. 5,4m2",
    mustBeNull: ["price_eur", "stock"],
  },
];

async function run(input: TestInput) {
  console.log(`\n=== ${input.label} ===\n${input.text}\n`);
  const product = await extractProduct(input.text);
  console.log(JSON.stringify(product, null, 2));

  const invented = input.mustBeNull.filter((field) => product[field] !== null);
  console.log(invented.length === 0 ? "✓ no invented values" : `✗ invented: ${invented.join(", ")}`);
  return invented.length === 0;
}

const ownText = process.argv.slice(2).join(" ");
if (ownText) {
  console.log(JSON.stringify(await extractProduct(ownText), null, 2));
} else {
  let passed = 0;
  for (const input of TEST_INPUTS) if (await run(input)) passed++;
  console.log(`\n${passed}/${TEST_INPUTS.length} inputs without invented values`);
}
