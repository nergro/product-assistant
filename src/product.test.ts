import { describe, expect, it } from "vitest";
import { buildContent, type Product } from "./product";

const product: Product = {
  id: "plumbing-011",
  name: "Sanitarinis silikonas Balta 310 ml",
  category: "plumbing",
  price_eur: 6.49,
  description: "Silikoninis hermetikas vonios ir virtuvės siūlėms sandarinti.",
  specs: [
    { name: "Talpa", value: "310 ml" },
    { name: "Spalva", value: "balta" },
  ],
  stock: 42,
  coverage_m2_per_unit: null,
};

describe("buildContent", () => {
  it("joins name, Lithuanian category, description and specs as labelled lines", () => {
    expect(buildContent(product)).toBe(
      [
        "Prekė: Sanitarinis silikonas Balta 310 ml",
        "Kategorija: Santechnika",
        "Aprašymas: Silikoninis hermetikas vonios ir virtuvės siūlėms sandarinti.",
        "Savybės: Talpa: 310 ml; Spalva: balta",
      ].join("\n"),
    );
  });

  it("leaves out price, stock and id", () => {
    const content = buildContent(product);
    expect(content).not.toContain("6.49");
    expect(content).not.toContain("42");
    expect(content).not.toContain("plumbing-011");
  });
});
