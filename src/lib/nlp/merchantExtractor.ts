import { findBestFuzzyMatch } from "@/lib/nlp/fuzzy";
import {
  MERCHANT_LEXICON,
  type MerchantDefinition,
} from "@/lib/nlp/lexicons/merchantLexicon";
import { normalizeText } from "@/lib/nlp/normalizeText";
import type { MerchantMatch } from "@/lib/nlp/types";

export const MERCHANTS = MERCHANT_LEXICON;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function aliasPattern(alias: string) {
  return new RegExp(`(^|\\s)(${escapeRegExp(alias)})(?=\\s|$)`, "i");
}

function toMerchantMatch({
  definition,
  end,
  isFuzzy,
  matchedText,
  similarity,
  start,
}: {
  definition: MerchantDefinition;
  end: number;
  isFuzzy: boolean;
  matchedText: string;
  similarity: number;
  start: number;
}): MerchantMatch {
  return {
    aliases: definition.aliases,
    category: definition.category,
    confidence: isFuzzy ? Math.max(0.72, similarity * 0.9) : 1,
    end,
    isFuzzy,
    matchedText,
    name: definition.name,
    removableFromDescription: definition.removableFromDescription,
    similarity,
    start,
  };
}

function findExactMerchant(text: string) {
  const sortedMerchants = [...MERCHANTS].sort(
    (left, right) =>
      Math.max(...right.aliases.map((alias) => alias.length)) -
      Math.max(...left.aliases.map((alias) => alias.length)),
  );

  let bestMatch: MerchantMatch | null = null;

  for (const merchant of sortedMerchants) {
    for (const alias of merchant.aliases) {
      const match = text.match(aliasPattern(alias));

      if (!match || match.index === undefined) {
        continue;
      }

      const leadingSpace = match[1].length;
      const start = match.index + leadingSpace;
      const end = start + match[2].length;

      if (bestMatch && bestMatch.start <= start && bestMatch.end >= end) {
        continue;
      }

      bestMatch = toMerchantMatch({
        definition: merchant,
        end,
        isFuzzy: false,
        matchedText: match[2],
        similarity: 1,
        start,
      });
    }
  }

  return bestMatch;
}

function windowCandidates(tokens: string[], alias: string) {
  const aliasLength = alias.split(" ").length;
  const windows: Array<{ text: string; tokenStart: number }> = [];

  for (let index = 0; index <= tokens.length - aliasLength; index += 1) {
    windows.push({
      text: tokens.slice(index, index + aliasLength).join(" "),
      tokenStart: index,
    });
  }

  return windows;
}

function tokenOffset(text: string, tokens: string[], tokenStart: number) {
  let cursor = 0;

  for (let index = 0; index < tokenStart; index += 1) {
    const position = text.indexOf(tokens[index], cursor);
    cursor = position === -1 ? cursor : position + tokens[index].length;
  }

  return text.indexOf(tokens[tokenStart], cursor);
}

function findFuzzyMerchant(text: string) {
  const tokens = text.split(/\s+/).filter(Boolean);
  let best: MerchantMatch | null = null;

  for (const merchant of MERCHANTS) {
    for (const alias of merchant.aliases) {
      if (alias.length < 4) {
        continue;
      }

      const candidates = windowCandidates(tokens, alias);
      const fuzzy = findBestFuzzyMatch({
        candidates: candidates.map((candidate) => candidate.text),
        threshold: alias.includes(" ") ? 0.86 : 0.82,
        value: alias,
      });

      if (!fuzzy?.isFuzzy) {
        continue;
      }

      const candidate = candidates.find((item) => item.text === fuzzy.candidate);

      if (!candidate) {
        continue;
      }

      const start = tokenOffset(text, tokens, candidate.tokenStart);

      if (start < 0) {
        continue;
      }

      const match = toMerchantMatch({
        definition: merchant,
        end: start + candidate.text.length,
        isFuzzy: true,
        matchedText: candidate.text,
        similarity: Number(fuzzy.similarity.toFixed(3)),
        start,
      });

      if (!best || match.confidence > best.confidence) {
        best = match;
      }
    }
  }

  return best;
}

export function extractMerchant(text: string): MerchantMatch | null {
  const searchable = normalizeText(text).replace(/[^a-z0-9]+/g, " ").trim();

  return findExactMerchant(searchable) ?? findFuzzyMerchant(searchable);
}

export function extractMerchants(text: string): MerchantMatch[] {
  const searchable = normalizeText(text).replace(/[^a-z0-9]+/g, " ").trim();
  const exact = findExactMerchant(searchable);
  const fuzzy = exact ? null : findFuzzyMerchant(searchable);

  return [exact, fuzzy].filter((match): match is MerchantMatch => match !== null);
}

export function allMerchantAliases() {
  return MERCHANTS.flatMap((merchant) => merchant.aliases);
}
