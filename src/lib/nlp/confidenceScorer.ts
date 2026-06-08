import type {
  CategoryInferenceResult,
  ConfidenceScore,
  DateMatch,
  MerchantMatch,
  NormalizedAmount,
} from "@/lib/nlp/types";

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function hasUsefulDescription(description: string) {
  return description.trim().length >= 2 && description.trim() !== "Pengeluaran";
}

function fuzzyPenalty({
  category,
  merchant,
}: {
  category: CategoryInferenceResult;
  merchant: MerchantMatch | null;
}) {
  const categoryPenalty = category.matches.some((match) => match.isFuzzy)
    ? 0.04
    : 0;
  const merchantPenalty = merchant?.isFuzzy ? 0.04 : 0;

  return categoryPenalty + merchantPenalty;
}

export function scoreConfidence({
  amount,
  category,
  description,
  dateMatch,
  merchant,
  segmentationConfidence,
  totalHandling,
  warnings,
}: {
  amount: NormalizedAmount;
  category: CategoryInferenceResult;
  dateMatch: DateMatch | null;
  description: string;
  merchant: MerchantMatch | null;
  segmentationConfidence: number;
  totalHandling: "none" | "single_total" | "summary_total_ignored";
  warnings: string[];
}): ConfidenceScore {
  const reasons: string[] = [];
  let score = 0.28;

  if (amount.isAmbiguous) {
    score += 0.13;
    reasons.push("Amount is ambiguous and interpreted as thousands.");
  } else {
    score += 0.3 * amount.confidence;
    reasons.push("Clear amount detected.");
  }

  if (hasUsefulDescription(description)) {
    score += 0.18;
    reasons.push("Description is present.");
  } else {
    score -= 0.08;
    reasons.push("Description is weak.");
  }

  if (category.category === "Other") {
    score += 0.03;
    reasons.push("No strong category keyword matched.");
  } else {
    score += 0.16 * category.confidence;
    reasons.push(`Category matched as ${category.category}.`);
  }

  if (merchant) {
    score += 0.07 * merchant.confidence;
    reasons.push(
      merchant.isFuzzy
        ? `Merchant fuzzy-matched as ${merchant.name}.`
        : `Merchant detected as ${merchant.name}.`,
    );
  }

  if (dateMatch?.date) {
    score += 0.04 * dateMatch.confidence;
    reasons.push(`Date detected from '${dateMatch.raw}'.`);
  }

  score += clamp(segmentationConfidence, 0.55, 1) * 0.06;

  if (totalHandling === "single_total") {
    score += 0.03;
    reasons.push("Single total amount detected.");
  }

  if (totalHandling === "summary_total_ignored") {
    score -= 0.02;
    reasons.push("Summary total was ignored to avoid duplicate expenses.");
  }

  const penalty = fuzzyPenalty({ category, merchant });

  if (penalty > 0) {
    score -= penalty;
    reasons.push("Fuzzy match penalty applied.");
  }

  if (warnings.length > 0) {
    score -= Math.min(0.12, warnings.length * 0.04);
    reasons.push(...warnings);
  }

  if (amount.isAmbiguous) {
    score = Math.min(score, 0.6);
  }

  if (category.category === "Other") {
    score = Math.min(score, 0.78);
  }

  const finalScore = Number(clamp(score, 0, 1).toFixed(2));

  return {
    reasons,
    score: finalScore,
    signals: {
      amount_confidence: amount.confidence,
      amount_is_ambiguous: amount.isAmbiguous,
      category: category.category,
      category_confidence: Number(category.confidence.toFixed(3)),
      date_confidence: dateMatch?.confidence ?? null,
      final_score: finalScore,
      merchant_confidence: merchant?.confidence ?? null,
      merchant_is_fuzzy: merchant?.isFuzzy ?? false,
      segmentation_confidence: segmentationConfidence,
      total_handling: totalHandling,
    },
  };
}
