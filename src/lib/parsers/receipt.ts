import { format, isValid, parse } from "date-fns";
import { inferCategory } from "@/lib/parsers/category-inference";
import { normalizeAmount } from "@/lib/parsers/amount-normalizer";

export type ParsedReceipt = {
  amount: number;
  categorySlug: string;
  merchant: string | null;
  parserConfidence: number;
  transactionDate: string | null;
};

export type ReceiptParseResult =
  | { success: true; data: ParsedReceipt }
  | { success: false; error: string };

const totalKeywords = [
  "grand total",
  "total bayar",
  "total payment",
  "amount due",
  "jumlah bayar",
  "total",
];

function parseReceiptAmount(value: string) {
  const normalized = value
    .replace(/[^\d.,]/g, "")
    .replace(/([.,])00$/, "");

  return normalizeAmount(normalized);
}

function extractAmounts(line: string) {
  return [...line.matchAll(/(?:rp\.?\s*)?(\d[\d.,]{2,})/gi)]
    .map((match) => parseReceiptAmount(match[1]))
    .filter((amount): amount is number => amount !== null);
}

function extractTotal(lines: string[]) {
  const candidates = lines
    .filter((line) =>
      totalKeywords.some((keyword) => line.toLowerCase().includes(keyword)),
    )
    .flatMap(extractAmounts);

  return candidates.length > 0 ? Math.max(...candidates) : null;
}

function extractMerchant(lines: string[]) {
  const ignored = /total|receipt|invoice|struk|nota|telp|phone|tanggal|date/i;

  return (
    lines.find(
      (line) =>
        line.length >= 3 &&
        line.length <= 80 &&
        /[a-z]/i.test(line) &&
        !ignored.test(line),
    ) ?? null
  );
}

function tryParseDate(text: string, pattern: string) {
  const parsed = parse(text, pattern, new Date());
  return isValid(parsed) ? format(parsed, "yyyy-MM-dd") : null;
}

function extractDate(text: string) {
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);

  if (isoMatch) {
    return tryParseDate(isoMatch[1], "yyyy-MM-dd");
  }

  const localMatch = text.match(/\b(\d{2})([/-])(\d{2})\2(\d{2,4})\b/);

  if (!localMatch) {
    return null;
  }

  const [, day, separator, month, year] = localMatch;
  return tryParseDate(
    `${day}${separator}${month}${separator}${year}`,
    year.length === 2 ? `dd${separator}MM${separator}yy` : `dd${separator}MM${separator}yyyy`,
  );
}

export function parseReceiptText(text: string): ReceiptParseResult {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const amount = extractTotal(lines);

  if (!amount) {
    return {
      success: false,
      error: "Total receipt tidak ditemukan.",
    };
  }

  const merchant = extractMerchant(lines);
  const transactionDate = extractDate(text);
  const category = inferCategory(`${merchant ?? ""} ${text}`);

  return {
    success: true,
    data: {
      amount,
      categorySlug: category.slug,
      merchant,
      parserConfidence: merchant && transactionDate ? 0.82 : 0.72,
      transactionDate,
    },
  };
}
