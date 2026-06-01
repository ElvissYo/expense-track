import { describe, expect, it } from "vitest";
import { parseReceiptText } from "@/lib/parsers/receipt";

describe("parseReceiptText", () => {
  it("extracts merchant, total, date, and category", () => {
    expect(
      parseReceiptText(`
        WARUNG MAKMUR
        01/06/2026
        Nasi Ayam       Rp20.000
        Es Teh           Rp5.000
        TOTAL BAYAR     Rp25.000
      `),
    ).toEqual({
      success: true,
      data: {
        amount: 25_000,
        categorySlug: "food-beverage",
        merchant: "WARUNG MAKMUR",
        parserConfidence: 0.82,
        transactionDate: "2026-06-01",
      },
    });
  });

  it("handles thousands with a decimal suffix", () => {
    expect(
      parseReceiptText(`
        TOKO BAJU
        Grand Total Rp25,000.00
      `),
    ).toMatchObject({
      success: true,
      data: { amount: 25_000, categorySlug: "shopping" },
    });
  });

  it("rejects OCR text without an explicit total", () => {
    expect(parseReceiptText("WARUNG\\nAyam 20.000")).toMatchObject({
      success: false,
    });
  });
});
