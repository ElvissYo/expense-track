import { normalizeAmount } from "@/lib/nlp/amountNormalizer";
import { allCategoryKeywords } from "@/lib/nlp/categoryRules";
import {
  CONNECTOR_WORDS,
  TIME_WORDS,
} from "@/lib/nlp/lexicons/stopwords";
import { allMerchantAliases } from "@/lib/nlp/merchantExtractor";
import type { Token, TokenType } from "@/lib/nlp/types";

const tokenPattern =
  /rp\.?\s*\d+(?:[.,]\d+)*(?:\s*(?:k|rb|ribu|rebu|jt|juta|perak|rupiah)\b)?|\d+(?:[.,]\d+)*(?:\s*(?:k|rb|ribu|rebu|jt|juta|perak|rupiah)\b)?|[a-z]+|[^\s]/gi;

const singleWordMerchantAliases = new Set(
  allMerchantAliases().filter((alias) => !alias.includes(" ")),
);

const singleWordCategoryKeywords = new Set(
  allCategoryKeywords().filter((keyword) => !keyword.includes(" ")),
);

function classifyToken(raw: string): Pick<Token, "amount" | "type"> {
  const amount = normalizeAmount(raw, { allowAmbiguousThousands: true });

  if (amount) {
    return { amount, type: "amount" };
  }

  const normalized = raw.toLowerCase();

  if (/^[,;]$/.test(normalized) || /^[.!?:]$/.test(normalized)) {
    return { amount: null, type: "punctuation" };
  }

  if (CONNECTOR_WORDS.has(normalized)) {
    return { amount: null, type: "connector" };
  }

  if (TIME_WORDS.has(normalized)) {
    return { amount: null, type: "time" };
  }

  if (singleWordMerchantAliases.has(normalized)) {
    return { amount: null, type: "merchant" };
  }

  if (singleWordCategoryKeywords.has(normalized)) {
    return { amount: null, type: "category_keyword" };
  }

  return { amount: null, type: "word" };
}

export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];

  for (const match of text.matchAll(tokenPattern)) {
    const raw = match[0];
    const start = match.index ?? 0;
    const { amount, type } = classifyToken(raw);

    tokens.push({
      amount,
      end: start + raw.length,
      index: tokens.length,
      normalized: raw.toLowerCase(),
      raw,
      start,
      type: type satisfies TokenType,
    });
  }

  return tokens;
}

export function isConnectorToken(token: Token) {
  return token.type === "connector" || token.type === "punctuation";
}
