import { normalizeAmount } from "@/lib/parsers/amount-normalizer";

const categoryAliases: Record<string, string> = {
  food: "food-beverage",
  makanan: "food-beverage",
  minuman: "food-beverage",
  transport: "transport",
  transportation: "transport",
  shopping: "shopping",
  belanja: "shopping",
  bills: "bills",
  tagihan: "bills",
  subscription: "subscription",
  langganan: "subscription",
  health: "health",
  kesehatan: "health",
  education: "education",
  edukasi: "education",
  entertainment: "entertainment",
  hiburan: "entertainment",
  transfer: "transfer",
  other: "other",
  lainnya: "other",
};

export type ParsedTelegramCommand = {
  amount: number;
  categorySlug: string;
  description: string;
  rawText: string;
};

export type TelegramCommandResult =
  | { success: true; data: ParsedTelegramCommand }
  | { success: false; error: string };

export function parseTelegramExpenseCommand(
  text: string,
): TelegramCommandResult {
  const match = text
    .trim()
    .match(/^\/expense(?:@\w+)?\s+(\S+)\s+(\S+)(?:\s+(.+))?$/i);

  if (!match) {
    return {
      success: false,
      error: "Format: /expense 25000 food nasi padang",
    };
  }

  const [, rawAmount, rawCategory, rawDescription] = match;
  const amount = normalizeAmount(rawAmount);
  const categorySlug = categoryAliases[rawCategory.toLowerCase()];
  const description = rawDescription?.trim();

  if (!amount) {
    return {
      success: false,
      error: "Nominal tidak valid. Contoh: 25000, 25k, atau 25.000.",
    };
  }

  if (!categorySlug) {
    return {
      success: false,
      error:
        "Kategori tidak dikenal. Gunakan food, transport, shopping, bills, subscription, health, education, entertainment, transfer, atau other.",
    };
  }

  if (!description) {
    return {
      success: false,
      error: "Tambahkan deskripsi. Contoh: /expense 25000 food nasi padang",
    };
  }

  return {
    success: true,
    data: {
      amount,
      categorySlug,
      description,
      rawText: text,
    },
  };
}
