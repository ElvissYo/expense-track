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

  it("extracts nominal transaksi from successful Gmail payment text", () => {
    expect(
      parseReceiptText(`
        Pembayaran Berhasil
        Merchant: PLN
        Nominal Transaksi Rp 100.000
        Waktu: 09/06/2026
      `),
    ).toMatchObject({
      success: true,
      data: {
        amount: 100_000,
        categorySlug: "bills",
        transactionDate: "2026-06-09",
      },
    });
  });

  it("extracts payment amount with IDR decimal formatting", () => {
    expect(
      parseReceiptText(`
        Your payment was successful
        Spotify
        Payment Amount IDR 55,000.00
      `),
    ).toMatchObject({
      success: true,
      data: { amount: 55_000, categorySlug: "subscription" },
    });
  });

  it("extracts total tagihan with Indonesian decimal formatting", () => {
    expect(
      parseReceiptText(`
        Pembayaran Berhasil
        Internet Rumah
        Total Tagihan Rp300.000,00
      `),
    ).toMatchObject({
      success: true,
      data: { amount: 300_000, categorySlug: "bills" },
    });
  });

  it("uses a single currency-marked amount when no explicit total label exists", () => {
    expect(
      parseReceiptText(`
        Transfer berhasil
        Ke Mama
        Rp200.000
      `),
    ).toMatchObject({
      success: true,
      data: { amount: 200_000, categorySlug: "transfer" },
    });
  });

  it("prefers the currency amount over transaction ids on the same line", () => {
    expect(
      parseReceiptText(`
        Pembayaran Berhasil
        Total Payment Rp25.000 Transaction ID 202606091234
      `),
    ).toMatchObject({
      success: true,
      data: { amount: 25_000 },
    });
  });

  it("does not treat invoice numbers as receipt totals", () => {
    expect(
      parseReceiptText(`
        Invoice No 202606091234
        Order ID 99887766
        Terima kasih
      `),
    ).toMatchObject({
      success: false,
    });
  });

  it("rejects OCR text without an explicit total", () => {
    expect(parseReceiptText("WARUNG\\nAyam 20.000")).toMatchObject({
      success: false,
    });
  });

  it("rejects a promo email that only mentions a single price", () => {
    expect(
      parseReceiptText(`
        Flash Sale Spesial!
        Sepatu impianmu cuma Rp199.000
        Berlaku hingga akhir bulan. Belanja sekarang!
        Unsubscribe
      `),
    ).toMatchObject({ success: false });
  });

  it("rejects a lone price without any transaction confirmation", () => {
    expect(
      parseReceiptText(`
        Newsletter Toko
        Harga tiket mulai Rp150.000
      `),
    ).toMatchObject({ success: false });
  });

  it("caps confidence for a weak single-currency total", () => {
    expect(
      parseReceiptText(`
        Transfer berhasil
        Ke Mama
        Rp200.000
      `),
    ).toMatchObject({
      success: true,
      data: { amount: 200_000, parserConfidence: 0.6 },
    });
  });

  it("parses a real Mandiri Livin' QRIS receipt, ignoring reference numbers", () => {
    expect(
      parseReceiptText(`
        Subject: Pembayaran Berhasil!
        From: "Livin'" <noreply.livin@bankmandiri.co.id>

        Pembayaran Berhasil
        Penerima
        PT Tokopedia
        Tanggal 11 Jul 2026
        Jam 14:39:31 WIB
        Nominal Transaksi Rp 13.000,00
        No. Referensi 2607111122532534256
        No. Ref. QRIS 607519192578
        Merchant PAN 9360089900000594006
        Customer PAN 9360000812060141949
      `),
    ).toMatchObject({
      success: true,
      data: {
        amount: 13_000,
        categorySlug: "shopping",
        transactionDate: "2026-07-11",
      },
    });
  });

  it("reads the merchant from a labelled line and ignores injected headers", () => {
    expect(
      parseReceiptText(`
        Subject: Pembayaran Berhasil
        From: noreply@bank.co.id
        Merchant: Kopi Kenangan
        Total Bayar Rp45.000
      `),
    ).toMatchObject({
      success: true,
      data: { merchant: "Kopi Kenangan", amount: 45_000 },
    });
  });
});
