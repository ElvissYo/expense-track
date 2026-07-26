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
  "amount paid",
  "grand total",
  "jumlah pembayaran",
  "total bayar",
  "total belanja",
  "total dibayar",
  "total pembayaran",
  "total payment",
  "total pesanan",
  "total tagihan",
  "total transaksi",
];

const amountKeywords = [
  "amount due",
  "biaya",
  "dibayar",
  "harga",
  "jumlah bayar",
  "nilai pembayaran",
  "nilai transaksi",
  "nominal",
  "nominal pembayaran",
  "nominal transaksi",
  "paid",
  "payment amount",
  "pembayaran",
  "tagihan",
];

const amountNoiseKeywords = [
  "cashback",
  "diskon",
  "invoice no",
  "id transaksi",
  "kode",
  "kode transaksi",
  "kupon",
  "nomor",
  "nomor transaksi",
  "order id",
  "poin",
  "points",
  "promo",
  "rekening",
  "reference",
  "ref ",
  "saldo",
  "virtual account",
  "voucher",
];

// Signals that a message is a real transaction confirmation, not a newsletter.
// Used to gate the permissive single-currency fallback so promotional emails
// that merely mention one price are not booked as expenses.
const confirmationSignals = [
  "berhasil",
  "sukses",
  "success",
  "successful",
  "paid",
  "dibayar",
  "lunas",
  "pembayaran",
  "payment",
  "struk",
  "receipt",
  "e-receipt",
  "invoice",
  "transaksi",
  "transaction",
  "order id",
  "no pesanan",
  "bukti pembayaran",
  "terima kasih",
  "thank you",
];

// Marketing/newsletter markers. When present without a strong total keyword the
// message is treated as promotional and rejected.
const marketingSignals = [
  "unsubscribe",
  "berhenti berlangganan",
  "flash sale",
  "gratis ongkir",
  "berlaku hingga",
  "syarat dan ketentuan",
  "diskon hingga",
  "voucher",
  "kupon",
  "poin kamu",
  "shop now",
  "belanja sekarang",
  "daftar sekarang",
  "penawaran",
];

type AmountCandidate = {
  amount: number;
  hasCurrencyMarker: boolean;
  hasTotalKeyword: boolean;
  line: string;
  score: number;
};

function parseReceiptAmount(value: string) {
  const suffixAmount = value.match(
    /(?:rp\.?\s*)?(\d+(?:[.,]\d+)?)\s*(k|rb|ribu|jt|juta)\b/i,
  );

  if (suffixAmount) {
    return normalizeAmount(`${suffixAmount[1]}${suffixAmount[2]}`);
  }

  let normalized = value
    .toLowerCase()
    .replace(/\b(?:rp|idr|rupiah)\b\.?/g, "")
    .replace(/,-/g, "")
    .replace(/[^\d.,]/g, "");

  if (!normalized) {
    return null;
  }

  const lastDot = normalized.lastIndexOf(".");
  const lastComma = normalized.lastIndexOf(",");
  const lastSeparator = Math.max(lastDot, lastComma);

  if (lastSeparator >= 0) {
    const separator = normalized[lastSeparator];
    const integerPart = normalized.slice(0, lastSeparator);
    const decimalPart = normalized.slice(lastSeparator + 1);
    const sameSeparatorCount = normalized
      .split("")
      .filter((character) => character === separator).length;
    const otherSeparator = separator === "." ? "," : ".";
    const hasOtherSeparator = normalized.includes(otherSeparator);

    // Payment emails often render IDR as "Rp12.500,00" or "IDR 12,500.00".
    // For IDR we drop the decimal-cents suffix before removing thousand marks.
    if (
      decimalPart.length === 2 &&
      (hasOtherSeparator ||
        (sameSeparatorCount === 1 &&
          integerPart.replace(/\D/g, "").length > 3))
    ) {
      normalized = integerPart;
    }
  }

  const integerDigits = normalized.replace(/[.,]/g, "");

  if (!integerDigits || /^0+$/.test(integerDigits)) {
    return null;
  }

  const amount = Number(integerDigits);

  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return null;
  }

  return amount;
}

function scoreAmountLine(
  line: string,
  hasCurrencyMarker: boolean,
  amountIndex: number,
) {
  const normalized = line.toLowerCase();
  const localPrefix = line
    .slice(Math.max(0, amountIndex - 40), amountIndex)
    .toLowerCase();
  const hasTotalKeyword = totalKeywords.some((keyword) =>
    normalized.includes(keyword),
  );
  const hasAmountKeyword = amountKeywords.some((keyword) =>
    normalized.includes(keyword),
  );
  const hasNoise = amountNoiseKeywords.some((keyword) =>
    normalized.includes(keyword),
  );
  const isLikelyReferenceNumber =
    /(?:invoice\s*(?:no|number)?|order\s*id|transaction\s*id|id\s*transaksi|kode\s*transaksi|nomor\s*transaksi|reference|ref|virtual\s*account|rekening)\s*[:#-]?\s*$/.test(
      localPrefix,
    );

  return (
    (hasTotalKeyword ? 8 : 0) +
    (hasAmountKeyword ? 5 : 0) +
    (hasCurrencyMarker ? 3 : 0) -
    (hasNoise ? 6 : 0) -
    (isLikelyReferenceNumber ? 8 : 0)
  );
}

function extractAmountCandidates(line: string) {
  const candidates: AmountCandidate[] = [];
  const seen = new Set<string>();
  const currencyPatterns = [
    /\b(?:rp|idr)\.?\s*(\d[\d.,\s]*\d(?:\s*(?:k|rb|ribu|jt|juta))?)(?:\s*,-)?/gi,
    /(\d[\d.,\s]*\d)\s*(?:rupiah|idr)\b/gi,
  ];
  const genericPattern = /\b(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,})(?:\s*,-)?\b/g;

  function addCandidate(
    rawValue: string,
    hasCurrencyMarker: boolean,
    amountIndex: number,
  ) {
    const amount = parseReceiptAmount(rawValue);

    if (!amount || amount > 999_999_999_999) {
      return;
    }

    const key = `${amount}:${hasCurrencyMarker}`;

    if (seen.has(key)) {
      return;
    }

    seen.add(key);
    candidates.push({
      amount,
      hasCurrencyMarker,
      hasTotalKeyword: totalKeywords.some((keyword) =>
        line.toLowerCase().includes(keyword),
      ),
      line,
      score: scoreAmountLine(line, hasCurrencyMarker, amountIndex),
    });
  }

  for (const pattern of currencyPatterns) {
    for (const match of line.matchAll(pattern)) {
      addCandidate(match[0], true, match.index);
    }
  }

  for (const match of line.matchAll(genericPattern)) {
    addCandidate(match[1], false, match.index);
  }

  return candidates;
}

type TotalTier =
  // Anchored by an explicit total keyword ("total bayar", "grand total").
  // Definitive receipt total — trusted on its own.
  | "total"
  // Anchored by a softer amount keyword ("harga", "nominal", "payment amount").
  // Trusted only when the text also confirms a real transaction.
  | "amount"
  // A lone currency amount with no anchoring keyword. Weakest signal.
  | "weak";

type ExtractedTotal = {
  amount: number;
  tier: TotalTier;
};

function extractTotal(lines: string[]): ExtractedTotal | null {
  const candidates = lines.flatMap(extractAmountCandidates);

  if (candidates.length === 0) {
    return null;
  }

  const strongCandidates = candidates.filter((candidate) => candidate.score >= 5);

  if (strongCandidates.length > 0) {
    const bestScore = Math.max(...strongCandidates.map((candidate) => candidate.score));
    const bestCandidates = strongCandidates.filter(
      (candidate) => candidate.score === bestScore,
    );
    const currencyCandidates = bestCandidates.filter(
      (candidate) => candidate.hasCurrencyMarker,
    );
    const winners =
      currencyCandidates.length > 0 ? currencyCandidates : bestCandidates;

    return {
      amount: Math.max(...winners.map((candidate) => candidate.amount)),
      tier: winners.some((candidate) => candidate.hasTotalKeyword)
        ? "total"
        : "amount",
    };
  }

  const currencyCandidates = candidates.filter(
    (candidate) => candidate.hasCurrencyMarker && candidate.score >= 0,
  );

  if (currencyCandidates.length === 1) {
    return { amount: currencyCandidates[0].amount, tier: "weak" };
  }

  return null;
}

const merchantLabel = /^(?:merchant|penerima|kepada|toko|store|payee|nama toko)\s*[:\-]\s*(.+)$/i;
// Header lines injected by the Gmail importer ("Subject:", "From:") plus common
// receipt boilerplate that should never be picked as the merchant name.
const merchantIgnored =
  /^(?:subject|from|to|dari|kepada yth)\b|total|receipt|invoice|struk|nota|telp|phone|tanggal|date|pembayaran berhasil|transaksi berhasil/i;

function extractMerchant(lines: string[]) {
  for (const line of lines) {
    const labelled = line.match(merchantLabel);

    if (labelled) {
      const name = labelled[1].trim();

      if (name.length >= 2 && name.length <= 80) {
        return name;
      }
    }
  }

  return (
    lines.find(
      (line) =>
        line.length >= 3 &&
        line.length <= 80 &&
        /[a-z]/i.test(line) &&
        !merchantIgnored.test(line),
    ) ?? null
  );
}

function tryParseDate(text: string, pattern: string) {
  const parsed = parse(text, pattern, new Date());
  return isValid(parsed) ? format(parsed, "yyyy-MM-dd") : null;
}

// Month names as written by Indonesian bank/e-wallet receipts (e.g. Mandiri
// Livin' "11 Jul 2026"), covering both Indonesian and English abbreviations.
const monthNames: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04",
  may: "05", mei: "05", jun: "06", jul: "07",
  aug: "08", agu: "08", ags: "08", agt: "08", agustus: "08",
  sep: "09", sept: "09", oct: "10", okt: "10",
  nov: "11", dec: "12", des: "12",
  januari: "01", februari: "02", maret: "03", april: "04",
  juni: "06", juli: "07", september: "09", oktober: "10",
  november: "11", desember: "12",
};

function extractDate(text: string) {
  const isoMatch = text.match(/\b(\d{4}-\d{2}-\d{2})\b/);

  if (isoMatch) {
    return tryParseDate(isoMatch[1], "yyyy-MM-dd");
  }

  // "11 Jul 2026" / "1 Agustus 2026" — day, month name, year.
  const namedMonth = text.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})\b/);

  if (namedMonth) {
    const [, day, monthWord, year] = namedMonth;
    const month = monthNames[monthWord.toLowerCase()];

    if (month) {
      return `${year}-${month}-${day.padStart(2, "0")}`;
    }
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
  const total = extractTotal(lines);

  if (!total) {
    return {
      success: false,
      error: "Total receipt tidak ditemukan.",
    };
  }

  const lowerText = text.toLowerCase();
  const hasConfirmation = confirmationSignals.some((signal) =>
    lowerText.includes(signal),
  );
  const looksPromotional = marketingSignals.some((signal) =>
    lowerText.includes(signal),
  );

  // Only an explicit total keyword bypasses the transaction-confirmation gate.
  // Softer amount keywords and lone currency amounts (the signals promo blasts
  // trip on) must also carry a confirmation signal, and must not read as a promo.
  if (total.tier !== "total" && (!hasConfirmation || looksPromotional)) {
    return {
      success: false,
      error: looksPromotional
        ? "Email terdeteksi promosi, bukan struk transaksi."
        : "Tidak ada konfirmasi transaksi yang jelas.",
    };
  }

  const merchant = extractMerchant(lines);
  const transactionDate = extractDate(text);
  const category = inferCategory(`${merchant ?? ""} ${text}`);
  const baseConfidence = merchant && transactionDate ? 0.82 : 0.72;

  return {
    success: true,
    data: {
      amount: total.amount,
      categorySlug: category.slug,
      merchant,
      // Unlabelled (weak) totals are inherently less certain even after passing
      // the confirmation gate, so cap them below the auto-confirm threshold.
      parserConfidence:
        total.tier === "weak" ? Math.min(baseConfidence, 0.6) : baseConfidence,
      transactionDate,
    },
  };
}
