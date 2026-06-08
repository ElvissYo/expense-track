import { extractDates } from "@/lib/nlp/dateExtractor";
import { segmentExpenses } from "@/lib/nlp/expenseSegmenter";
import {
  pairItemWithAmount,
  type ItemAmountPairing,
} from "@/lib/nlp/itemAmountPairer";
import { extractMerchant, extractMerchants } from "@/lib/nlp/merchantExtractor";
import { normalizeText } from "@/lib/nlp/normalizeText";
import { buildParserDebug } from "@/lib/nlp/parserDebug";
import { tokenize } from "@/lib/nlp/tokenizer";
import {
  parsedSmartExpenseArraySchema,
  type SmartExpenseParseResult,
  type SmartExpenseParserOptions,
} from "@/lib/nlp/types";

type SegmentPlan = {
  segments: ReturnType<typeof segmentExpenses>;
  totalHandling: "none" | "single_total" | "summary_total_ignored";
  warnings: string[];
};

function averageConfidence(pairings: ItemAmountPairing[]) {
  if (pairings.length === 0) {
    return 0;
  }

  const total = pairings.reduce(
    (sum, pairing) => sum + pairing.expense.confidence,
    0,
  );

  return Number((total / pairings.length).toFixed(2));
}

function amountValue(segmentText: string) {
  return tokenize(segmentText).find((token) => token.amount !== null)?.amount
    ?.amount;
}

function applyTotalHandling(
  segments: ReturnType<typeof segmentExpenses>,
): SegmentPlan {
  if (segments.length === 0) {
    return { segments, totalHandling: "none", warnings: [] };
  }

  if (segments.length === 1) {
    return {
      segments,
      totalHandling: /\btotal\b/.test(segments[0].text)
        ? "single_total"
        : "none",
      warnings: [],
    };
  }

  const lastSegment = segments[segments.length - 1];

  if (!/\btotal\b/.test(lastSegment.text)) {
    return { segments, totalHandling: "none", warnings: [] };
  }

  const totalAmount = amountValue(lastSegment.text);
  const previousTotal = segments
    .slice(0, -1)
    .reduce((sum, segment) => sum + (amountValue(segment.text) ?? 0), 0);

  if (totalAmount && previousTotal === totalAmount) {
    return {
      segments: segments.slice(0, -1),
      totalHandling: "summary_total_ignored",
      warnings: ["Summary total was ignored to avoid duplicate expenses."],
    };
  }

  return { segments, totalHandling: "none", warnings: [] };
}

function segmentationConfidence({
  segmentCount,
  totalHandling,
}: {
  segmentCount: number;
  totalHandling: SegmentPlan["totalHandling"];
}) {
  if (totalHandling === "summary_total_ignored") {
    return 0.84;
  }

  return segmentCount > 1 ? 0.88 : 0.96;
}

function contextualMerchant(normalizedText: string) {
  const merchant = extractMerchant(normalizedText);
  const firstAmount = tokenize(normalizedText).find(
    (token) => token.amount !== null,
  );

  if (!merchant || !firstAmount || merchant.start > firstAmount.start) {
    return null;
  }

  if (
    merchant.removableFromDescription ||
    merchant.category === "Shopping" ||
    merchant.name === "Shopee"
  ) {
    return merchant;
  }

  return null;
}

export function smartExpenseParser(
  inputText: string,
  options: SmartExpenseParserOptions = {},
): SmartExpenseParseResult {
  const rawText = inputText.trim();
  const normalizedText = normalizeText(rawText);
  const tokens = tokenize(normalizedText);
  const dateResult = extractDates(
    normalizedText,
    options.referenceDate ?? new Date(),
  );
  const segmentPlan = applyTotalHandling(segmentExpenses(normalizedText, tokens));
  const segments = segmentPlan.segments;
  const warnings = [...dateResult.warnings, ...segmentPlan.warnings];
  const merchants = extractMerchants(normalizedText);
  const dateMatch =
    dateResult.matches.find((match) => match.date !== null) ?? null;
  const contextMerchant = contextualMerchant(normalizedText);
  const segmentConfidence = segmentationConfidence({
    segmentCount: segments.length,
    totalHandling: segmentPlan.totalHandling,
  });

  if (!rawText || segments.length === 0) {
    const debug = buildParserDebug({
      dateResult,
      merchants,
      normalizedText,
      originalText: rawText,
      pairings: [],
      segments,
      tokens,
      warnings: [...warnings, "No amount candidate detected."],
    });

    return {
      averageConfidence: 0,
      debug,
      error: "Tidak ada nominal pengeluaran yang bisa dibaca.",
      expenses: [],
      normalizedText,
      rawText,
      success: false,
    };
  }

  const pairings = segments
    .map((segment) =>
      pairItemWithAmount({
        contextMerchant,
        dateMatch,
        segment,
        segmentationConfidence: segmentConfidence,
        totalHandling: segmentPlan.totalHandling,
        warnings,
      }),
    )
    .filter((pairing): pairing is ItemAmountPairing => pairing !== null);

  const parsed = parsedSmartExpenseArraySchema.safeParse(
    pairings.map((pairing) => pairing.expense),
  );
  const debug = buildParserDebug({
    dateResult,
    merchants,
    normalizedText,
    originalText: rawText,
    pairings,
    segments,
    tokens,
    warnings,
  });

  if (!parsed.success) {
    return {
      averageConfidence: 0,
      debug: {
        ...debug,
        warnings: [
          ...debug.warnings,
          "Parsed output did not pass smart expense schema validation.",
        ],
      },
      error: "Parser belum bisa menghasilkan expense yang valid.",
      expenses: [],
      normalizedText,
      rawText,
      success: false,
    };
  }

  return {
    averageConfidence: averageConfidence(pairings),
    debug,
    expenses: parsed.data,
    normalizedText,
    rawText,
    success: true,
  };
}
