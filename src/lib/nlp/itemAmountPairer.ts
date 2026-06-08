import { inferCategory } from "@/lib/nlp/categoryInferer";
import { scoreConfidence } from "@/lib/nlp/confidenceScorer";
import { extractMerchant } from "@/lib/nlp/merchantExtractor";
import { LEADING_FILLER_WORDS } from "@/lib/nlp/lexicons/stopwords";
import { tokenize } from "@/lib/nlp/tokenizer";
import type {
  CategoryInferenceResult,
  ConfidenceScore,
  DateMatch,
  ExpenseSegment,
  MerchantMatch,
  ParsedSmartExpense,
  Token,
} from "@/lib/nlp/types";

export type ItemAmountPairing = {
  category: CategoryInferenceResult;
  confidence: ConfidenceScore;
  expense: ParsedSmartExpense;
};

const leadingConnectorsPattern =
  /^(?:sama|dan|terus|lalu|plus|juga|abis\s+itu)\b\s*/i;
const trailingConnectorsPattern =
  /\s*\b(?:sama|dan|terus|lalu|plus|juga|abis\s+itu)\s*$/i;
const datePhrasePattern =
  /\b(?:hari ini|tadi(?: malam| pagi| siang| sore)?|kemarin(?: malam| pagi| siang| sore)?|besok|lusa|minggu lalu|bulan lalu|(?:tanggal|tgl)\s+\d{1,2}|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{1,2}\s+(?:januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|ags|september|sep|oktober|okt|november|nov|desember|des)|(?:hari\s+)?(?:senin|selasa|rabu|kamis|jumat|sabtu|minggu))\b/gi;

function removeRanges(text: string, ranges: Array<{ start: number; end: number }>) {
  return [...ranges]
    .sort((left, right) => right.start - left.start)
    .reduce(
      (current, range) => current.slice(0, range.start) + current.slice(range.end),
      text,
    );
}

function cleanupSpaces(value: string) {
  return value
    .replace(datePhrasePattern, " ")
    .replace(/\btotal\b/gi, " ")
    .replace(/\b(?:sama|plus)\b/gi, " dan ")
    .replace(/[;,]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(leadingConnectorsPattern, "")
    .replace(trailingConnectorsPattern, "")
    .trim();
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function removeMerchantPhrase(description: string, merchant: MerchantMatch) {
  let cleaned = description;

  for (const alias of merchant.aliases) {
    const pattern = new RegExp(
      `\\b(?:di|dari)?\\s*${escapeRegExp(alias)}\\b`,
      "gi",
    );
    cleaned = cleaned.replace(pattern, " ");
  }

  return cleanupSpaces(cleaned);
}

function stripLeadingActionWords(value: string) {
  const words = value.split(" ").filter(Boolean);

  while (words.length > 1 && LEADING_FILLER_WORDS.has(words[0])) {
    words.shift();
  }

  return words.join(" ");
}

function hasMeaningfulWords(value: string) {
  return value.split(/\s+/).filter(Boolean).length > 0;
}

function titleCase(value: string) {
  const preserveUppercase = new Set(["MCD", "KFC", "PLN", "DANA", "OVO", "BCA", "BRI", "BNI"]);
  const cleaned = value.trim().replace(/\s+/g, " ");

  if (preserveUppercase.has(cleaned.toUpperCase())) {
    return cleaned.toUpperCase();
  }

  return cleaned.replace(/\b[a-z]/g, (character) => character.toUpperCase());
}

function normalizeDescriptionAlias(value: string) {
  if (value.toLowerCase() === "geprek") {
    return "ayam geprek";
  }

  return value;
}

function selectAmountToken(tokens: Token[]) {
  const amountTokens = tokens.filter((token) => token.amount !== null);
  const clearAmount = amountTokens.find((token) => !token.amount?.isAmbiguous);

  return clearAmount ?? amountTokens[amountTokens.length - 1] ?? null;
}

function buildDescription(segment: string, amountToken: Token, merchant: MerchantMatch | null) {
  let description = removeRanges(segment, [
    { start: amountToken.start, end: amountToken.end },
  ]);

  description = cleanupSpaces(description);

  if (merchant?.removableFromDescription) {
    const withoutMerchant = stripLeadingActionWords(
      removeMerchantPhrase(description, merchant),
    );

    if (hasMeaningfulWords(withoutMerchant)) {
      description = withoutMerchant;
    }
  }

  description = stripLeadingActionWords(cleanupSpaces(description));
  description = cleanupSpaces(description);
  description = normalizeDescriptionAlias(description);

  if (!description && merchant) {
    return merchant.name;
  }

  return titleCase(description || "Pengeluaran");
}

function buildReasoning({
  amountToken,
  description,
  merchant,
}: {
  amountToken: Token;
  description: string;
  merchant: MerchantMatch | null;
}) {
  const amount = amountToken.amount;

  if (!amount) {
    return `Detected item '${description}' without a usable amount.`;
  }

  if (amount.isAmbiguous) {
    return `Interpreted ambiguous amount '${amount.raw}' as Rp${amount.amount.toLocaleString("id-ID")} for '${description}'.`;
  }

  if (merchant) {
    return `Detected item '${description}' with amount ${amount.raw} and merchant ${merchant.name}.`;
  }

  return `Detected item '${description}' with amount ${amount.raw}.`;
}

export function pairItemWithAmount({
  contextMerchant,
  dateMatch,
  segment,
  segmentationConfidence,
  totalHandling,
  warnings,
}: {
  contextMerchant: MerchantMatch | null;
  dateMatch: DateMatch | null;
  segment: ExpenseSegment;
  segmentationConfidence: number;
  totalHandling: "none" | "single_total" | "summary_total_ignored";
  warnings: string[];
}): ItemAmountPairing | null {
  const segmentTokens = tokenize(segment.text);
  const amountToken = selectAmountToken(segmentTokens);

  if (!amountToken?.amount) {
    return null;
  }

  const merchant = extractMerchant(segment.text) ?? contextMerchant;
  const description = buildDescription(segment.text, amountToken, merchant);
  const category = inferCategory({
    description,
    merchant: merchant?.name ?? null,
    rawText: [segment.text, contextMerchant?.name ?? ""].join(" "),
  });
  const confidence = scoreConfidence({
    amount: amountToken.amount,
    category,
    dateMatch,
    description,
    merchant,
    segmentationConfidence,
    totalHandling,
    warnings,
  });

  return {
    category,
    confidence,
    expense: {
      amount: amountToken.amount.amount,
      category: category.category,
      confidence: confidence.score,
      description,
      merchant: merchant?.name ?? null,
      reasoning: buildReasoning({ amountToken, description, merchant }),
      transaction_date: dateMatch?.date ?? null,
    },
  };
}
