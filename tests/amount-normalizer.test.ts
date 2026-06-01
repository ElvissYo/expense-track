import { describe, expect, it } from "vitest";
import { normalizeAmount } from "@/lib/parsers/amount-normalizer";

describe("normalizeAmount", () => {
  it.each([
    ["25000", 25_000],
    ["25.000", 25_000],
    ["Rp25.000", 25_000],
    ["20k", 20_000],
    ["1,5jt", 1_500_000],
  ])("normalizes %s", (input, expected) => {
    expect(normalizeAmount(input)).toBe(expected);
  });

  it.each(["", "gratis", "12.5.2k", "-5000", "0"])(
    "rejects invalid amount %s",
    (input) => {
      expect(normalizeAmount(input)).toBeNull();
    },
  );
});
