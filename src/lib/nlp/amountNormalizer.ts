import type { NormalizedAmount } from "@/lib/nlp/types";

const suffixMultipliers: Record<string, number> = {
  k: 1_000,
  rb: 1_000,
  ribu: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
  perak: 1,
  rupiah: 1,
};

type NormalizeAmountOptions = {
  allowAmbiguousThousands?: boolean;
};

function isLikelyYear(value: number) {
  return value >= 1900 && value <= 2099;
}

function isGroupedThousands(value: string) {
  return /^\d{1,3}(?:[.,]\d{3})+$/.test(value);
}

function parseDecimalNumber(value: string) {
  const normalized = value.replace(",", ".");

  if ((normalized.match(/\./g) ?? []).length > 1) {
    return null;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function buildAmount({
  amount,
  confidence,
  isAmbiguous,
  multiplier,
  normalized,
  raw,
  suffix,
}: NormalizedAmount) {
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
    return null;
  }

  return {
    amount,
    confidence,
    isAmbiguous,
    multiplier,
    normalized,
    raw,
    suffix,
  } satisfies NormalizedAmount;
}

export function normalizeAmount(
  value: string,
  options: NormalizeAmountOptions = {},
): NormalizedAmount | null {
  const raw = value.trim();
  const compact = raw
    .toLowerCase()
    .replace(/\brp\.?\s*/g, "")
    .replace(/\s+/g, "")
    .replace(/rebu/g, "ribu");

  const match = compact.match(
    /^(\d+(?:[.,]\d+)*)(k|rb|ribu|jt|juta|perak|rupiah)?$/,
  );

  if (!match) {
    return null;
  }

  const [, numericText, suffix = ""] = match;
  const multiplier = suffix ? suffixMultipliers[suffix] : 1;

  if (!multiplier) {
    return null;
  }

  if (suffix) {
    const parsedNumber =
      multiplier > 1
        ? parseDecimalNumber(numericText)
        : Number(numericText.replace(/[.,]/g, ""));

    if (parsedNumber === null || !Number.isFinite(parsedNumber)) {
      return null;
    }

    return buildAmount({
      amount: parsedNumber * multiplier,
      confidence: 1,
      isAmbiguous: false,
      multiplier,
      normalized: compact,
      raw,
      suffix,
    });
  }

  if (/[.,]/.test(numericText)) {
    if (!isGroupedThousands(numericText)) {
      return null;
    }

    return buildAmount({
      amount: Number(numericText.replace(/[.,]/g, "")),
      confidence: 0.95,
      isAmbiguous: false,
      multiplier: 1,
      normalized: compact,
      raw,
      suffix: null,
    });
  }

  const integer = Number(numericText);

  if (!Number.isInteger(integer) || integer <= 0) {
    return null;
  }

  if (integer >= 1_000) {
    if (isLikelyYear(integer)) {
      return null;
    }

    return buildAmount({
      amount: integer,
      confidence: 0.9,
      isAmbiguous: false,
      multiplier: 1,
      normalized: compact,
      raw,
      suffix: null,
    });
  }

  if (options.allowAmbiguousThousands && integer >= 10) {
    return buildAmount({
      amount: integer * 1_000,
      confidence: 0.45,
      isAmbiguous: true,
      multiplier: 1_000,
      normalized: compact,
      raw,
      suffix: null,
    });
  }

  return null;
}
