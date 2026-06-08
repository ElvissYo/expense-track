import { isConnectorToken } from "@/lib/nlp/tokenizer";
import type { ExpenseSegment, Token } from "@/lib/nlp/types";

function meaningfulTokensBetween(tokens: Token[], start: number, end: number) {
  return tokens.filter(
    (token) =>
      token.start >= start &&
      token.end <= end &&
      token.type !== "amount" &&
      token.type !== "time" &&
      !isConnectorToken(token),
  );
}

function compactSegment(text: string) {
  return text.replace(/^[\s,;]+|[\s,;]+$/g, "").trim();
}

export function segmentExpenses(text: string, tokens: Token[]): ExpenseSegment[] {
  const amountTokens = tokens.filter((token) => token.amount !== null);
  const clearAmountTokens = amountTokens.filter(
    (token) => !token.amount?.isAmbiguous,
  );
  const candidateAmountTokens =
    clearAmountTokens.length > 0 ? clearAmountTokens : amountTokens;

  if (candidateAmountTokens.length === 0) {
    return [];
  }

  if (candidateAmountTokens.length === 1) {
    return [
      {
        amountTokens: amountTokens,
        end: text.length,
        reason: "single amount candidate",
        start: 0,
        text: text.trim(),
      },
    ];
  }

  const segments: ExpenseSegment[] = [];
  let cursor = 0;

  for (let index = 0; index < candidateAmountTokens.length; index += 1) {
    const amountToken = candidateAmountTokens[index];
    const nextAmountToken = candidateAmountTokens[index + 1];
    const hasWordsBeforeAmount =
      meaningfulTokensBetween(tokens, cursor, amountToken.start).length > 0;
    const end =
      hasWordsBeforeAmount || !nextAmountToken
        ? amountToken.end
        : nextAmountToken.start;
    const rawSegment = text.slice(cursor, end);
    const segmentText = compactSegment(rawSegment);

    if (segmentText) {
      segments.push({
        amountTokens: amountTokens.filter(
          (token) => token.start >= cursor && token.end <= end,
        ),
        end,
        reason: hasWordsBeforeAmount
          ? "amount boundary after item text"
          : "amount-first boundary before next amount",
        start: cursor,
        text: segmentText,
      });
    }

    cursor = end;
  }

  return segments;
}
