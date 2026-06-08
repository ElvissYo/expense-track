import { describe, expect, it } from "vitest";
import { normalizeAmount } from "@/lib/nlp/amountNormalizer";
import { extractDates } from "@/lib/nlp/dateExtractor";
import { smartExpenseParser } from "@/lib/nlp/smartExpenseParser";

const referenceDate = new Date(2026, 5, 8, 12, 0, 0);

function expectParsed(input: string) {
  const result = smartExpenseParser(input, { referenceDate });

  expect(result.success, result.success ? undefined : result.error).toBe(true);

  if (!result.success) {
    throw new Error(result.error);
  }

  return result;
}

describe("smartExpenseParser", () => {
  it.each([
    {
      input: "ayam 20k sama cabe 5k",
      expected: [
        { amount: 20_000, category: "Food & Beverage", description: "Ayam" },
        { amount: 5_000, category: "Food & Beverage", description: "Cabe" },
      ],
    },
    {
      input: "kopi 18rb parkir 2rb gojek 25rb",
      expected: [
        { amount: 18_000, category: "Food & Beverage", description: "Kopi" },
        { amount: 2_000, category: "Transport", description: "Parkir" },
        { amount: 25_000, category: "Transport", description: "Gojek" },
      ],
    },
    {
      input: "bayar netflix 54 ribu",
      expected: [
        {
          amount: 54_000,
          category: "Subscription",
          description: "Netflix",
          merchant: "Netflix",
        },
      ],
    },
    {
      input: "gojek ke kampus 23k",
      expected: [
        {
          amount: 23_000,
          category: "Transport",
          description: "Gojek Ke Kampus",
          merchant: "Gojek",
        },
      ],
    },
    {
      input: "makan bakso 15000 terus es teh 5000",
      expected: [
        { amount: 15_000, category: "Food & Beverage", description: "Bakso" },
        { amount: 5_000, category: "Food & Beverage", description: "Es Teh" },
      ],
    },
    {
      input: "indomaret 73.500 beli susu roti aqua",
      expected: [
        {
          amount: 73_500,
          category: "Food & Beverage",
          description: "Susu Roti Aqua",
          merchant: "Indomaret",
        },
      ],
    },
    {
      input: "tadi beli kopi 18rb terus parkir 2rb",
      expected: [
        {
          amount: 18_000,
          category: "Food & Beverage",
          description: "Kopi",
          transaction_date: "2026-06-08",
        },
        {
          amount: 2_000,
          category: "Transport",
          description: "Parkir",
          transaction_date: "2026-06-08",
        },
      ],
    },
    {
      input: "kemarin shopee skincare 120k",
      expected: [
        {
          amount: 120_000,
          category: "Shopping",
          description: "Skincare",
          merchant: "Shopee",
          transaction_date: "2026-06-07",
        },
      ],
    },
    {
      input: "tf ke mama 200rb",
      expected: [
        {
          amount: 200_000,
          category: "Transfer",
          description: "Transfer Ke Mama",
        },
      ],
    },
    {
      input: "pulsa 50k sama paket data 75k",
      expected: [
        { amount: 50_000, category: "Bills", description: "Pulsa" },
        { amount: 75_000, category: "Bills", description: "Paket Data" },
      ],
    },
    {
      input: "warung padang 30rb",
      expected: [
        {
          amount: 30_000,
          category: "Food & Beverage",
          description: "Warung Padang",
        },
      ],
    },
    {
      input: "kopi kenangan 28k",
      expected: [
        {
          amount: 28_000,
          category: "Food & Beverage",
          description: "Kopi Kenangan",
          merchant: "Kopi Kenangan",
        },
      ],
    },
    {
      input: "beli ayam geprek sama es teh total 27000",
      expected: [
        {
          amount: 27_000,
          category: "Food & Beverage",
          description: "Ayam Geprek Dan Es Teh",
        },
      ],
    },
    {
      input: "grab 32rb dari rumah ke mall",
      expected: [
        {
          amount: 32_000,
          category: "Transport",
          description: "Grab Dari Rumah Ke Mall",
          merchant: "Grab",
        },
      ],
    },
    {
      input: "bayar wifi 300 ribu",
      expected: [
        { amount: 300_000, category: "Bills", description: "Wifi" },
      ],
    },
    {
      input: "tanggal 5 beli buku 80rb",
      expected: [
        {
          amount: 80_000,
          category: "Education",
          description: "Buku",
          transaction_date: "2026-06-05",
        },
      ],
    },
    {
      input: "nonton 45k sama popcorn 25k",
      expected: [
        {
          amount: 45_000,
          category: "Entertainment",
          description: "Nonton",
        },
        {
          amount: 25_000,
          category: "Food & Beverage",
          description: "Popcorn",
        },
      ],
    },
    {
      input: "bensin 35rb parkir 5rb",
      expected: [
        { amount: 35_000, category: "Transport", description: "Bensin" },
        { amount: 5_000, category: "Transport", description: "Parkir" },
      ],
    },
    {
      input: "listrik 250k",
      expected: [
        { amount: 250_000, category: "Bills", description: "Listrik" },
      ],
    },
    {
      input: "topup gopay 100rb",
      expected: [
        {
          amount: 100_000,
          category: "Transfer",
          description: "Topup Gopay",
          merchant: "GoPay",
        },
      ],
    },
    {
      input: "beli 2 ayam 40rb",
      expected: [
        {
          amount: 40_000,
          category: "Food & Beverage",
          description: "2 Ayam",
        },
      ],
    },
    {
      input: "40rb ayam geprek",
      expected: [
        {
          amount: 40_000,
          category: "Food & Beverage",
          description: "Ayam Geprek",
        },
      ],
    },
    {
      input: "rp 20.000 kopi",
      expected: [
        { amount: 20_000, category: "Food & Beverage", description: "Kopi" },
      ],
    },
    {
      input: "es teh rp5.000",
      expected: [
        { amount: 5_000, category: "Food & Beverage", description: "Es Teh" },
      ],
    },
    {
      input: "1.5jt laptop second",
      expected: [
        { amount: 1_500_000, category: "Shopping", description: "Laptop Second" },
      ],
    },
    {
      input: "1,5jt hp",
      expected: [
        { amount: 1_500_000, category: "Shopping", description: "Hp" },
      ],
    },
    {
      input: "spotify 55k",
      expected: [
        {
          amount: 55_000,
          category: "Subscription",
          description: "Spotify",
          merchant: "Spotify",
        },
      ],
    },
    {
      input: "obat apotek 45rb",
      expected: [
        { amount: 45_000, category: "Health", description: "Obat Apotek" },
      ],
    },
    {
      input: "course udemy 120rb",
      expected: [
        { amount: 120_000, category: "Education", description: "Course Udemy" },
      ],
    },
    {
      input: "tiket bioskop 50rb",
      expected: [
        {
          amount: 50_000,
          category: "Entertainment",
          description: "Tiket Bioskop",
        },
      ],
    },
    {
      input: "belanja shopee 230.000",
      expected: [
        {
          amount: 230_000,
          category: "Shopping",
          description: "Belanja",
          merchant: "Shopee",
        },
      ],
    },
    {
      input: "grabfood 60k",
      expected: [
        {
          amount: 60_000,
          category: "Food & Beverage",
          description: "Grabfood",
          merchant: "GrabFood",
        },
      ],
    },
    {
      input: "dana transfer 75k",
      expected: [
        {
          amount: 75_000,
          category: "Transfer",
          description: "Dana Transfer",
          merchant: "DANA",
        },
      ],
    },
    {
      input: "paket data 100 ribu",
      expected: [
        { amount: 100_000, category: "Bills", description: "Paket Data" },
      ],
    },
    {
      input: "alfamart 32.500",
      expected: [
        {
          amount: 32_500,
          category: "Shopping",
          description: "Alfamart",
          merchant: "Alfamart",
        },
      ],
    },
    {
      input: "beli roti susu 25rb di indomaret",
      expected: [
        {
          amount: 25_000,
          category: "Food & Beverage",
          description: "Roti Susu",
          merchant: "Indomaret",
        },
      ],
    },
    {
      input: "tadi malam makan sate 35rb",
      expected: [
        {
          amount: 35_000,
          category: "Food & Beverage",
          description: "Sate",
          transaction_date: "2026-06-08",
        },
      ],
    },
    {
      input: "hari minggu nonton 45k sama popcorn 25k",
      expected: [
        {
          amount: 45_000,
          category: "Entertainment",
          description: "Nonton",
          transaction_date: "2026-06-07",
        },
        {
          amount: 25_000,
          category: "Food & Beverage",
          description: "Popcorn",
          transaction_date: "2026-06-07",
        },
      ],
    },
  ])("parses $input", ({ input, expected }) => {
    const result = expectParsed(input);

    expect(result.expenses).toMatchObject(expected);
    expect(result.averageConfidence).toBeGreaterThan(0);
    expect(result.debug.normalized_text).toBeTruthy();
    expect(result.debug.detected_amounts.length).toBeGreaterThanOrEqual(
      expected.length,
    );
  });

  it("keeps ambiguous shorthand amounts but lowers confidence", () => {
    const ayam = expectParsed("ayam 20");
    const makan = expectParsed("makan 25");

    expect(ayam.expenses).toMatchObject([
      { amount: 20_000, category: "Food & Beverage", description: "Ayam" },
    ]);
    expect(makan.expenses).toMatchObject([
      { amount: 25_000, category: "Food & Beverage", description: "Makan" },
    ]);
    expect(ayam.expenses[0].confidence).toBeLessThanOrEqual(0.6);
    expect(makan.expenses[0].confidence).toBeLessThanOrEqual(0.6);
  });

  it("fails safely for non-expense text", () => {
    const result = smartExpenseParser("halo apa kabar", { referenceDate });

    expect(result.success).toBe(false);
    expect(result.expenses).toEqual([]);
    expect(result.averageConfidence).toBe(0);
    expect(result.debug.warnings).toContain("No amount candidate detected.");
  });
});

describe("normalizeAmount", () => {
  it.each([
    ["20k", 20_000],
    ["20rb", 20_000],
    ["20 ribu", 20_000],
    ["20 rebu", 20_000],
    ["20.000", 20_000],
    ["20,000", 20_000],
    ["Rp20.000", 20_000],
    ["rp 20 rb", 20_000],
    ["15000", 15_000],
    ["1.5jt", 1_500_000],
    ["1,5jt", 1_500_000],
    ["2 juta", 2_000_000],
    ["500 perak", 500],
    ["500 rupiah", 500],
  ])("normalizes %s", (input, expectedAmount) => {
    expect(normalizeAmount(input)?.amount).toBe(expectedAmount);
  });

  it("does not treat small standalone quantities as amounts", () => {
    expect(normalizeAmount("2", { allowAmbiguousThousands: true })).toBeNull();
  });
});

describe("extractDates", () => {
  it.each([
    ["hari ini kopi 20k", "2026-06-08"],
    ["tadi beli kopi 20k", "2026-06-08"],
    ["kemarin kopi 20k", "2026-06-07"],
    ["tanggal 5 beli buku 80rb", "2026-06-05"],
    ["5 juni beli buku 80rb", "2026-06-05"],
    ["minggu lalu parkir 5rb", "2026-06-01"],
    ["hari minggu nonton 45k", "2026-06-07"],
  ])("extracts %s", (input, expectedDate) => {
    expect(extractDates(input, referenceDate).transactionDate).toBe(expectedDate);
  });

  it("detects besok but does not use it as expense date", () => {
    const result = extractDates("besok bayar wifi 300rb", referenceDate);

    expect(result.transactionDate).toBeNull();
    expect(result.warnings[0]).toContain("besok");
  });
});
