import { describe, expect, it } from "vitest";
import { smartExpenseParser } from "@/lib/nlp/smartExpenseParser";
import type { ExpenseCategoryName } from "@/lib/nlp/types";

const referenceDate = new Date(2026, 5, 8, 12, 0, 0);

type ExpectedItem = {
  amount: number;
  category: ExpenseCategoryName | ExpenseCategoryName[];
  merchant?: string | null;
  minConfidence?: number;
};

type BenchmarkCase = {
  expected?: ExpectedItem[];
  input: string;
  shouldFail?: boolean;
};

const cases: BenchmarkCase[] = [
  { input: "ayam 20k sama cabe 5k", expected: [
    { amount: 20_000, category: "Food & Beverage", minConfidence: 0.85 },
    { amount: 5_000, category: "Food & Beverage", minConfidence: 0.85 },
  ] },
  { input: "kopi 18rb parkir 2rb gojek 25rb", expected: [
    { amount: 18_000, category: "Food & Beverage" },
    { amount: 2_000, category: "Transport" },
    { amount: 25_000, category: "Transport", merchant: "Gojek" },
  ] },
  { input: "bayar netflix 54 ribu", expected: [
    { amount: 54_000, category: "Subscription", merchant: "Netflix" },
  ] },
  { input: "gojek ke kampus 23k", expected: [
    { amount: 23_000, category: "Transport", merchant: "Gojek" },
  ] },
  { input: "makan bakso 15000 terus es teh 5000", expected: [
    { amount: 15_000, category: "Food & Beverage" },
    { amount: 5_000, category: "Food & Beverage" },
  ] },
  { input: "indomaret 73.500 beli susu roti aqua", expected: [
    { amount: 73_500, category: "Food & Beverage", merchant: "Indomaret" },
  ] },
  { input: "tadi beli kopi 18rb terus parkir 2rb", expected: [
    { amount: 18_000, category: "Food & Beverage" },
    { amount: 2_000, category: "Transport" },
  ] },
  { input: "kemarin shopee skincare 120k", expected: [
    { amount: 120_000, category: "Shopping", merchant: "Shopee" },
  ] },
  { input: "tf ke mama 200rb", expected: [
    { amount: 200_000, category: "Transfer" },
  ] },
  { input: "pulsa 50k sama paket data 75k", expected: [
    { amount: 50_000, category: "Bills" },
    { amount: 75_000, category: "Bills" },
  ] },
  { input: "warung padang 30rb", expected: [
    { amount: 30_000, category: "Food & Beverage" },
  ] },
  { input: "kopi kenangan 28k", expected: [
    { amount: 28_000, category: "Food & Beverage", merchant: "Kopi Kenangan" },
  ] },
  { input: "beli ayam geprek sama es teh total 27000", expected: [
    { amount: 27_000, category: "Food & Beverage" },
  ] },
  { input: "grab 32rb dari rumah ke mall", expected: [
    { amount: 32_000, category: "Transport", merchant: "Grab" },
  ] },
  { input: "bayar wifi 300 ribu", expected: [
    { amount: 300_000, category: "Bills" },
  ] },
  { input: "tanggal 5 beli buku 80rb", expected: [
    { amount: 80_000, category: "Education" },
  ] },
  { input: "nonton 45k sama popcorn 25k", expected: [
    { amount: 45_000, category: "Entertainment" },
    { amount: 25_000, category: "Food & Beverage" },
  ] },
  { input: "bensin 35rb parkir 5rb", expected: [
    { amount: 35_000, category: "Transport" },
    { amount: 5_000, category: "Transport" },
  ] },
  { input: "listrik 250k", expected: [
    { amount: 250_000, category: "Bills" },
  ] },
  { input: "topup gopay 100rb", expected: [
    { amount: 100_000, category: "Transfer", merchant: "GoPay" },
  ] },
  { input: "ayam 20", expected: [
    { amount: 20_000, category: "Food & Beverage", minConfidence: 0.45 },
  ] },
  { input: "makan 25", expected: [
    { amount: 25_000, category: "Food & Beverage", minConfidence: 0.45 },
  ] },
  { input: "beli 2 ayam 40rb", expected: [
    { amount: 40_000, category: "Food & Beverage" },
  ] },
  { input: "40rb ayam geprek", expected: [
    { amount: 40_000, category: "Food & Beverage" },
  ] },
  { input: "rp 20.000 kopi", expected: [
    { amount: 20_000, category: "Food & Beverage" },
  ] },
  { input: "es teh rp5.000", expected: [
    { amount: 5_000, category: "Food & Beverage" },
  ] },
  { input: "1.5jt laptop second", expected: [
    { amount: 1_500_000, category: "Shopping" },
  ] },
  { input: "1,5jt hp", expected: [
    { amount: 1_500_000, category: "Shopping" },
  ] },
  { input: "spotify 55k", expected: [
    { amount: 55_000, category: "Subscription", merchant: "Spotify" },
  ] },
  { input: "obat apotek 45rb", expected: [
    { amount: 45_000, category: "Health" },
  ] },
  { input: "course udemy 120rb", expected: [
    { amount: 120_000, category: "Education" },
  ] },
  { input: "tiket bioskop 50rb", expected: [
    { amount: 50_000, category: "Entertainment" },
  ] },
  { input: "belanja shopee 230.000", expected: [
    { amount: 230_000, category: "Shopping", merchant: "Shopee" },
  ] },
  { input: "grabfood 60k", expected: [
    { amount: 60_000, category: "Food & Beverage", merchant: "GrabFood" },
  ] },
  { input: "dana transfer 75k", expected: [
    { amount: 75_000, category: "Transfer", merchant: "DANA" },
  ] },
  { input: "paket data 100 ribu", expected: [
    { amount: 100_000, category: "Bills" },
  ] },
  { input: "alfamart 32.500", expected: [
    { amount: 32_500, category: "Shopping", merchant: "Alfamart" },
  ] },
  { input: "beli roti susu 25rb di indomaret", expected: [
    { amount: 25_000, category: "Food & Beverage", merchant: "Indomaret" },
  ] },
  { input: "tadi malam makan sate 35rb", expected: [
    { amount: 35_000, category: "Food & Beverage" },
  ] },
  { input: "halo apa kabar", shouldFail: true },
  { input: "indomret 25rb", expected: [
    { amount: 25_000, category: "Shopping", merchant: "Indomaret", minConfidence: 0.75 },
  ] },
  { input: "kopken 28k", expected: [
    { amount: 28_000, category: "Food & Beverage", merchant: "Kopi Kenangan" },
  ] },
  { input: "grabfud ayam 35rb", expected: [
    { amount: 35_000, category: "Food & Beverage", merchant: "GrabFood" },
  ] },
  { input: "gofud geprek 32k", expected: [
    { amount: 32_000, category: "Food & Beverage", merchant: "GoFood" },
  ] },
  { input: "shopeefood ayam 30k", expected: [
    { amount: 30_000, category: "Food & Beverage", merchant: "GoFood" },
  ] },
  { input: "gojekk 24rb ke kampus", expected: [
    { amount: 24_000, category: "Transport", merchant: "Gojek" },
  ] },
  { input: "netflx 54rb", expected: [
    { amount: 54_000, category: "Subscription", merchant: "Netflix" },
  ] },
  { input: "spotipy 55rb", expected: [
    { amount: 55_000, category: "Subscription", merchant: "Spotify" },
  ] },
  { input: "mkn ayam 20rb", expected: [
    { amount: 20_000, category: "Food & Beverage" },
  ] },
  { input: "bli kopi 18rb", expected: [
    { amount: 18_000, category: "Food & Beverage" },
  ] },
  { input: "byr wifi 300rb", expected: [
    { amount: 300_000, category: "Bills" },
  ] },
  { input: "prkir 2rb", expected: [
    { amount: 2_000, category: "Transport" },
  ] },
  { input: "bnsin 35rb", expected: [
    { amount: 35_000, category: "Transport" },
  ] },
  { input: "nasi padang 30rb es teh 5rb", expected: [
    { amount: 30_000, category: "Food & Beverage" },
    { amount: 5_000, category: "Food & Beverage" },
  ] },
  { input: "indomaret susu 15rb roti 12rb aqua 5rb", expected: [
    { amount: 15_000, category: "Food & Beverage", merchant: "Indomaret" },
    { amount: 12_000, category: "Food & Beverage", merchant: "Indomaret" },
    { amount: 5_000, category: "Food & Beverage", merchant: "Indomaret" },
  ] },
  { input: "shopee skincare 120k ongkir 10k", expected: [
    { amount: 120_000, category: "Shopping", merchant: "Shopee" },
    { amount: 10_000, category: ["Shopping", "Transport"], merchant: "Shopee" },
  ] },
  { input: "makan ayam 20rb es teh 5rb total 25rb", expected: [
    { amount: 20_000, category: "Food & Beverage" },
    { amount: 5_000, category: "Food & Beverage" },
  ] },
  { input: "indomaret beli roti susu aqua total 73500", expected: [
    { amount: 73_500, category: "Food & Beverage", merchant: "Indomaret" },
  ] },
  { input: "2 kopi 30rb", expected: [
    { amount: 30_000, category: "Food & Beverage" },
  ] },
  { input: "beli 3 roti 45rb", expected: [
    { amount: 45_000, category: "Food & Beverage" },
  ] },
  { input: "tanggal 5 ayam 20rb", expected: [
    { amount: 20_000, category: "Food & Beverage" },
  ] },
  { input: "tgl 5 beli buku 80rb", expected: [
    { amount: 80_000, category: "Education" },
  ] },
  { input: "5 juni beli obat 45rb", expected: [
    { amount: 45_000, category: "Health" },
  ] },
  { input: "kemarin malam sate 35rb", expected: [
    { amount: 35_000, category: "Food & Beverage" },
  ] },
  { input: "tadi pagi kopi 18rb", expected: [
    { amount: 18_000, category: "Food & Beverage" },
  ] },
  { input: "gojek dari rumah ke kampus 23rb", expected: [
    { amount: 23_000, category: "Transport", merchant: "Gojek" },
  ] },
  { input: "grab ke mall 32k", expected: [
    { amount: 32_000, category: "Transport", merchant: "Grab" },
  ] },
  { input: "mcd 55rb", expected: [
    { amount: 55_000, category: "Food & Beverage", merchant: "McDonald's" },
  ] },
  { input: "kfc 60rb", expected: [
    { amount: 60_000, category: "Food & Beverage", merchant: "KFC" },
  ] },
  { input: "mixue 18k", expected: [
    { amount: 18_000, category: "Food & Beverage", merchant: "Mixue" },
  ] },
  { input: "token listrik 100rb", expected: [
    { amount: 100_000, category: "Bills" },
  ] },
  { input: "paket data telkomsel 75rb", expected: [
    { amount: 75_000, category: "Bills" },
  ] },
  { input: "top up ovo 100rb", expected: [
    { amount: 100_000, category: "Transfer", merchant: "OVO" },
  ] },
  { input: "shopeepay 200rb", expected: [
    { amount: 200_000, category: "Transfer", merchant: "ShopeePay" },
  ] },
  { input: "tf mama 200rb", expected: [
    { amount: 200_000, category: "Transfer" },
  ] },
  { input: "kirim uang ke adik 150rb", expected: [
    { amount: 150_000, category: "Transfer" },
  ] },
  { input: "udemy course 120rb", expected: [
    { amount: 120_000, category: "Education" },
  ] },
  { input: "buku kuliah 80rb", expected: [
    { amount: 80_000, category: "Education" },
  ] },
  { input: "bioskop 50rb popcorn 25rb", expected: [
    { amount: 50_000, category: "Entertainment" },
    { amount: 25_000, category: "Food & Beverage" },
  ] },
  { input: "game steam 90rb", expected: [
    { amount: 90_000, category: "Entertainment" },
  ] },
];

function expectCategory(
  actual: ExpenseCategoryName,
  expected: ExpenseCategoryName | ExpenseCategoryName[],
) {
  if (Array.isArray(expected)) {
    expect(expected).toContain(actual);
    return;
  }

  expect(actual).toBe(expected);
}

describe("smartExpenseParser benchmark", () => {
  it.each(cases)("$input", ({ expected, input, shouldFail }) => {
    const result = smartExpenseParser(input, { referenceDate });

    if (shouldFail) {
      expect(result.success).toBe(false);
      return;
    }

    expect(result.success, result.success ? undefined : result.error).toBe(true);

    if (!result.success || !expected) {
      return;
    }

    expect(result.expenses).toHaveLength(expected.length);

    expected.forEach((item, index) => {
      const actual = result.expenses[index];

      expect(actual.amount).toBe(item.amount);
      expectCategory(actual.category, item.category);

      if (item.merchant !== undefined) {
        expect(actual.merchant).toBe(item.merchant);
      }

      expect(actual.confidence).toBeGreaterThanOrEqual(
        item.minConfidence ?? 0.7,
      );
    });
  });

  it("covers the required golden set", () => {
    expect(cases).toHaveLength(80);
  });
});
