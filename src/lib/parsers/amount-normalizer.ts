const suffixMultipliers: Record<string, number> = {
  k: 1_000,
  rb: 1_000,
  ribu: 1_000,
  jt: 1_000_000,
  juta: 1_000_000,
};

export function normalizeAmount(value: string): number | null {
  const normalized = value
    .toLowerCase()
    .trim()
    .replace(/^rp\.?\s*/, "")
    .replace(/\s+/g, "");
  const match = normalized.match(/^([\d.,]+)(k|rb|ribu|jt|juta)?$/);

  if (!match) {
    return null;
  }

  const [, numericValue, suffix = ""] = match;
  const multiplier = suffixMultipliers[suffix] ?? 1;
  let decimalValue: string;

  if (multiplier > 1) {
    decimalValue = numericValue.replace(",", ".");

    if ((decimalValue.match(/\./g) ?? []).length > 1) {
      return null;
    }
  } else {
    decimalValue = numericValue.replace(/[.,]/g, "");
  }

  const amount = Number(decimalValue) * multiplier;

  if (!Number.isFinite(amount) || amount <= 0 || !Number.isInteger(amount)) {
    return null;
  }

  return amount;
}
