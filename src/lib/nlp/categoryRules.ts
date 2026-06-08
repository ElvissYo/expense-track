import { CATEGORY_LEXICON } from "@/lib/nlp/lexicons/categoryLexicon";
import type { ExpenseCategoryName } from "@/lib/nlp/types";

export type CategoryRule = {
  keywords: string[];
  name: ExpenseCategoryName;
  slug: string;
};

export const CATEGORY_RULES: CategoryRule[] = CATEGORY_LEXICON.map((rule) => ({
  keywords: rule.keywords.map((keyword) => keyword.term),
  name: rule.name,
  slug: rule.slug,
}));

export const CATEGORY_SLUG_BY_NAME = CATEGORY_RULES.reduce<
  Record<ExpenseCategoryName, string>
>(
  (accumulator, rule) => ({
    ...accumulator,
    [rule.name]: rule.slug,
  }),
  {
    "Food & Beverage": "food-beverage",
    Transport: "transport",
    Shopping: "shopping",
    Bills: "bills",
    Subscription: "subscription",
    Health: "health",
    Education: "education",
    Entertainment: "entertainment",
    Transfer: "transfer",
    Other: "other",
  },
);

export function categoryKeywordWeight(keyword: string) {
  for (const rule of CATEGORY_LEXICON) {
    const match = rule.keywords.find((candidate) => candidate.term === keyword);

    if (match) {
      return match.weight;
    }
  }

  return keyword.includes(" ") ? 1.25 : 1;
}

export function categoryNameToSlug(categoryName: ExpenseCategoryName) {
  return CATEGORY_SLUG_BY_NAME[categoryName] ?? "other";
}

export function categorySlugToName(slug: string): ExpenseCategoryName {
  return (
    CATEGORY_RULES.find((rule) => rule.slug === slug)?.name ??
    (slug === "other" ? "Other" : "Other")
  );
}

export function normalizeForRuleMatching(value: string) {
  return ` ${value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
}

export function allCategoryKeywords() {
  return CATEGORY_RULES.flatMap((rule) => rule.keywords);
}
