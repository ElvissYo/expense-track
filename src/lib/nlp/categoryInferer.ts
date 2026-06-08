import { findBestFuzzyMatch } from "@/lib/nlp/fuzzy";
import {
  CATEGORY_RULES,
  categoryKeywordWeight,
  categoryNameToSlug,
  normalizeForRuleMatching,
} from "@/lib/nlp/categoryRules";
import { extractMerchant } from "@/lib/nlp/merchantExtractor";
import {
  EXPENSE_CATEGORY_NAMES,
  type CategoryInferenceResult,
  type CategoryMatch,
  type ExpenseCategoryName,
} from "@/lib/nlp/types";

function emptyScores() {
  return EXPENSE_CATEGORY_NAMES.reduce<Record<ExpenseCategoryName, number>>(
    (scores, category) => ({
      ...scores,
      [category]: 0,
    }),
    {
      "Food & Beverage": 0,
      Transport: 0,
      Shopping: 0,
      Bills: 0,
      Subscription: 0,
      Health: 0,
      Education: 0,
      Entertainment: 0,
      Transfer: 0,
      Other: 0,
    },
  );
}

function keywordExists(normalizedText: string, keyword: string) {
  const normalizedKeyword = normalizeForRuleMatching(keyword).trim();
  return normalizedText.includes(` ${normalizedKeyword} `);
}

function normalizedTokens(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function candidateWindows(tokens: string[], keyword: string) {
  const size = keyword.split(" ").length;
  const windows: string[] = [];

  for (let index = 0; index <= tokens.length - size; index += 1) {
    windows.push(tokens.slice(index, index + size).join(" "));
  }

  return windows;
}

function findFuzzyKeyword(text: string, keyword: string) {
  if (keyword.length < 5) {
    return null;
  }

  return findBestFuzzyMatch({
    candidates: candidateWindows(normalizedTokens(text), keyword),
    threshold: keyword.includes(" ") ? 0.86 : 0.82,
    value: keyword,
  });
}

function addScore(
  scores: Record<ExpenseCategoryName, number>,
  category: ExpenseCategoryName,
  amount: number,
) {
  scores[category] = Number((scores[category] + amount).toFixed(3));
}

export function inferCategory({
  description,
  merchant,
  rawText,
}: {
  description: string;
  merchant?: string | null;
  rawText?: string;
}): CategoryInferenceResult {
  const merchantMatch = extractMerchant([merchant ?? "", rawText ?? ""].join(" "));
  const combinedText = [description, merchant ?? "", rawText ?? ""].join(" ");
  const normalized = normalizeForRuleMatching(combinedText);
  const matches: CategoryMatch[] = [];
  const scores = emptyScores();

  for (const rule of CATEGORY_RULES) {
    for (const keyword of rule.keywords) {
      if (keywordExists(normalized, keyword)) {
        const weight = categoryKeywordWeight(keyword);
        matches.push({
          category: rule.name,
          isFuzzy: false,
          keyword,
          similarity: 1,
          weight,
        });
        addScore(scores, rule.name, weight);
        continue;
      }

      const fuzzy = findFuzzyKeyword(combinedText, keyword);

      if (fuzzy?.isFuzzy) {
        const weight = Number((categoryKeywordWeight(keyword) * fuzzy.similarity * 0.75).toFixed(3));
        matches.push({
          category: rule.name,
          isFuzzy: true,
          keyword,
          similarity: Number(fuzzy.similarity.toFixed(3)),
          weight,
        });
        addScore(scores, rule.name, weight);
      }
    }
  }

  if (merchantMatch?.category) {
    const merchantWeight =
      (merchantMatch.removableFromDescription ? 0.9 : 1.35) *
      merchantMatch.confidence;
    matches.push({
      category: merchantMatch.category,
      isFuzzy: merchantMatch.isFuzzy,
      keyword: merchantMatch.name,
      similarity: merchantMatch.similarity,
      weight: Number(merchantWeight.toFixed(3)),
    });
    addScore(scores, merchantMatch.category, merchantWeight);
  }

  if (
    merchantMatch?.category === "Shopping" &&
    merchantMatch.removableFromDescription &&
    scores["Food & Beverage"] > 0
  ) {
    scores.Shopping = Math.max(0, Number((scores.Shopping - 1).toFixed(3)));
  }

  if (/\b(?:bayar|tagihan)\b/.test(normalized)) {
    addScore(scores, "Bills", 0.25);
  }

  if (/\b(?:transfer|kirim uang|topup)\b/.test(normalized)) {
    addScore(scores, "Transfer", 0.35);
  }

  if (/\b(?:ke|dari)\b/.test(normalized) && /\b(?:gojek|grab|maxim)\b/.test(normalized)) {
    addScore(scores, "Transport", 0.45);
  }

  const best = Object.entries(scores).sort(
    ([, leftScore], [, rightScore]) => rightScore - leftScore,
  )[0] as [ExpenseCategoryName, number] | undefined;

  if (!best || best[1] <= 0) {
    return {
      category: "Other",
      confidence: 0.45,
      matches: [],
      scores,
      slug: "other",
    };
  }

  const [category, score] = best;

  return {
    category,
    confidence: Math.min(0.95, 0.68 + score * 0.08),
    matches,
    scores,
    slug: categoryNameToSlug(category),
  };
}
