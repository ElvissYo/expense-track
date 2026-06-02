import { normalizeAmount } from "@/lib/parsers/amount-normalizer";
import { inferCategory } from "@/lib/parsers/category-inference";

export type NaturalLanguageItem = {
  amount: number;
  categorySlug: string;
  description: string;
  parserConfidence: number;
};

export type NaturalLanguageResult =
  | { success: true; items: NaturalLanguageItem[]; rawText: string }
  | { success: false; error: string };

function titleCase(value: string) {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

export function parseNaturalLanguageExpenses(
  text: string,
): NaturalLanguageResult {
  const rawText = text.trim();
  const segments = rawText
    .split(/\s+(?:sama|dan)\s+|\s*&\s*|,\s+/i)
    .map((segment) => segment.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return {
      success: false,
      error: "Tulis pengeluaran, misalnya: ayam 20k sama cabe 5k",
    };
  }

  const items: NaturalLanguageItem[] = [];

  for (const segment of segments) {
    const match = segment.match(
      /^(.+?)\s+(rp\.?\s*)?([\d.,]+\s*(?:k|rb|ribu|jt|juta)?)$/i,
    );

    if (!match) {
      return {
        success: false,
        error: `Bagian "${segment}" belum terbaca. Contoh: ayam 20k sama cabe 5k`,
      };
    }

    const [, rawDescription, , rawAmount] = match;
    const amount = normalizeAmount(rawAmount);

    if (!amount) {
      return {
        success: false,
        error: `Nominal "${rawAmount}" tidak valid.`,
      };
    }

    const description = titleCase(rawDescription);
    const category = inferCategory(description);

    items.push({
      amount,
      categorySlug: category.slug,
      description,
      parserConfidence: category.confidence,
    });
  }

  return {
    success: true,
    items,
    rawText,
  };
}
