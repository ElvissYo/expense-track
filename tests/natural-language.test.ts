import { describe, expect, it } from "vitest";
import { parseNaturalLanguageExpenses } from "@/lib/parsers/natural-language";

describe("parseNaturalLanguageExpenses", () => {
  it("parses multiple expenses separated by sama", () => {
    expect(parseNaturalLanguageExpenses("ayam 20k sama cabe 5k")).toEqual({
      success: true,
      rawText: "ayam 20k sama cabe 5k",
      items: [
        {
          amount: 20_000,
          categorySlug: "food-beverage",
          description: "Ayam",
          parserConfidence: 0.9,
        },
        {
          amount: 5_000,
          categorySlug: "food-beverage",
          description: "Cabe",
          parserConfidence: 0.9,
        },
      ],
    });
  });

  it("assigns other when no category keyword is found", () => {
    expect(parseNaturalLanguageExpenses("biaya admin 7k")).toMatchObject({
      success: true,
      items: [{ amount: 7_000, categorySlug: "other" }],
    });
  });

  it("keeps comma decimals inside abbreviated amounts", () => {
    expect(parseNaturalLanguageExpenses("baju 1,5jt")).toMatchObject({
      success: true,
      items: [{ amount: 1_500_000, categorySlug: "shopping" }],
    });
  });

  it("accepts a space before an Indonesian amount suffix", () => {
    expect(parseNaturalLanguageExpenses("gojek 18 ribu")).toMatchObject({
      success: true,
      items: [{ amount: 18_000, categorySlug: "transport" }],
    });
  });

  it("rejects partial parsing", () => {
    expect(
      parseNaturalLanguageExpenses("ayam 20k sama catatan tanpa nominal"),
    ).toMatchObject({ success: false });
  });
});
