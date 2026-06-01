import { describe, expect, it } from "vitest";
import { normalizeMerchant } from "@/lib/merchant";

describe("normalizeMerchant", () => {
  it("normalizes merchant spelling for conservative duplicate matching", () => {
    expect(normalizeMerchant("  Toko-Maju, Jakarta! ")).toBe(
      "toko maju jakarta",
    );
  });

  it("keeps missing merchants empty", () => {
    expect(normalizeMerchant(null)).toBeUndefined();
  });
});
