export function normalizeMerchant(value: string | null | undefined) {
  return value
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}
