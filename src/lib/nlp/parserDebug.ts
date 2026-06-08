import type { ItemAmountPairing } from "@/lib/nlp/itemAmountPairer";
import type {
  DateExtractionResult,
  ExpenseSegment,
  MerchantMatch,
  ParserDebug,
  Token,
} from "@/lib/nlp/types";

export function buildParserDebug({
  dateResult,
  merchants,
  normalizedText,
  originalText,
  pairings,
  segments,
  tokens,
  warnings,
}: {
  dateResult: DateExtractionResult;
  merchants: MerchantMatch[];
  normalizedText: string;
  originalText: string;
  pairings: ItemAmountPairing[];
  segments: ExpenseSegment[];
  tokens: Token[];
  warnings: string[];
}): ParserDebug {
  return {
    category_matches: pairings.map((pairing) => ({
      category: pairing.category.category,
      description: pairing.expense.description,
      matches: pairing.category.matches,
    })),
    category_scores: pairings.map((pairing) => ({
      description: pairing.expense.description,
      scores: pairing.category.scores,
    })),
    confidence_breakdown: pairings.map((pairing) => ({
      description: pairing.expense.description,
      signals: pairing.confidence.signals,
    })),
    confidence_reasons: pairings.map((pairing) => ({
      description: pairing.expense.description,
      reasons: pairing.confidence.reasons,
      score: pairing.confidence.score,
    })),
    detected_amounts: tokens
      .filter((token) => token.amount !== null)
      .map((token) => ({
        amount: token.amount?.amount ?? 0,
        confidence: token.amount?.confidence ?? 0,
        is_ambiguous: token.amount?.isAmbiguous ?? false,
        raw: token.raw,
        token_index: token.index,
      })),
    date_candidates: dateResult.matches,
    detected_merchants: merchants.map((merchant) => ({
      confidence: merchant.confidence,
      is_fuzzy: merchant.isFuzzy,
      matched_text: merchant.matchedText,
      name: merchant.name,
      similarity: merchant.similarity,
    })),
    normalized_text: normalizedText,
    original_text: originalText,
    segments: segments.map((segment) => ({
      amount_count: segment.amountTokens.length,
      reason: segment.reason,
      text: segment.text,
    })),
    tokens: tokens.map((token) => ({
      amount: token.amount?.amount ?? null,
      end: token.end,
      raw: token.raw,
      start: token.start,
      type: token.type,
    })),
    warnings,
  };
}
