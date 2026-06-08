import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { findAvailableCategory } from "@/lib/categories";
import { createImportLog } from "@/lib/import-logs";
import { categoryNameToSlug } from "@/lib/nlp/categoryRules";
import { smartExpenseParser } from "@/lib/nlp/smartExpenseParser";
import type { ParsedSmartExpense, SmartExpenseParseResult } from "@/lib/nlp/types";

const TELEGRAM_NLP_SOURCE = "telegram_nlp" as const;

function formatRupiah(amount: number) {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

function buildHelpReply() {
  return [
    "Aku belum bisa membaca pengeluaran ini. Coba tulis seperti:",
    "ayam 20k sama cabe 5k",
    "atau",
    "/expense 25000 food nasi padang",
  ].join("\n");
}

function buildSummary(items: ParsedSmartExpense[], lowConfidence: boolean) {
  const lines = [
    lowConfidence
      ? "Aku mendeteksi pengeluaran, tapi masih kurang yakin:"
      : `Aku mendeteksi ${items.length} pengeluaran:`,
    ...items.map(
      (item, index) =>
        `${index + 1}. ${item.description} - ${formatRupiah(item.amount)} - ${item.category}`,
    ),
    "",
    lowConfidence
      ? "Cek lagi di dashboard ya."
      : "Status: needs review di dashboard.",
  ];

  return lines.join("\n");
}

async function createTelegramSmartNlpImportLog({
  admin,
  expenseId,
  message,
  parserResult,
  rawText,
  chatId,
  messageId,
  status,
  userId,
}: {
  admin: SupabaseClient;
  chatId: number;
  expenseId?: string | null;
  message: string;
  messageId: number;
  parserResult: SmartExpenseParseResult;
  rawText: string;
  status: "needs_review" | "failed";
  userId: string;
}) {
  await createImportLog({
    admin,
    expenseId: expenseId ?? null,
    externalId: `telegram:${chatId}:${messageId}:${TELEGRAM_NLP_SOURCE}`,
    message,
    parsedOutput: parserResult.success ? parserResult.expenses : null,
    rawPayload: {
      average_confidence: parserResult.averageConfidence,
      chat_id: chatId,
      debug: parserResult.debug,
      message_id: messageId,
      parser: "smart_nlp",
      processing_status: parserResult.success
        ? "needs_review"
        : "parser_failed",
    },
    rawText,
    source: TELEGRAM_NLP_SOURCE,
    status,
    userId,
  });
}

async function resolveCategoryId({
  admin,
  item,
  userId,
}: {
  admin: SupabaseClient;
  item: ParsedSmartExpense;
  userId: string;
}) {
  const slug = categoryNameToSlug(item.category);

  try {
    return (await findAvailableCategory(admin, userId, slug)).id;
  } catch (error) {
    if (slug === "other") {
      throw error;
    }

    return (await findAvailableCategory(admin, userId, "other")).id;
  }
}

async function saveTelegramSmartNlpExpenses({
  admin,
  chatId,
  messageId,
  parserResult,
  rawText,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  chatId: number;
  messageId: number;
  parserResult: Extract<SmartExpenseParseResult, { success: true }>;
  rawText: string;
  transactionDate: string;
  userId: string;
}) {
  const rows = await Promise.all(
    parserResult.expenses.map(async (item, index) => ({
      amount: item.amount,
      category_id: await resolveCategoryId({ admin, item, userId }),
      currency: "IDR",
      description: item.description,
      external_id: `telegram:${chatId}:${messageId}:${TELEGRAM_NLP_SOURCE}:${index}`,
      merchant: item.merchant,
      original_input_type: "telegram_text",
      parsed_items: parserResult.expenses,
      parser_confidence: parserResult.averageConfidence,
      raw_text: rawText,
      source: TELEGRAM_NLP_SOURCE,
      status: "needs_review",
      transaction_date: item.transaction_date ?? transactionDate,
      user_id: userId,
    })),
  );

  const { data, error } = await admin
    .from("expenses")
    .insert(rows)
    .select("id");

  if (error?.code === "23505") {
    return "Pesan ini sudah pernah diproses.";
  }

  if (error) {
    throw new Error("Telegram smart NLP expense insert failed.");
  }

  await createTelegramSmartNlpImportLog({
    admin,
    chatId,
    expenseId: data?.[0]?.id ? String(data[0].id) : null,
    message: `Parsed ${parserResult.expenses.length} Telegram expense item(s) with smart NLP.`,
    messageId,
    parserResult,
    rawText,
    status: "needs_review",
    userId,
  });

  return buildSummary(
    parserResult.expenses,
    parserResult.averageConfidence < 0.7 ||
      parserResult.expenses.some((item) => item.confidence < 0.7),
  );
}

export async function processTelegramSmartExpenseText({
  admin,
  chatId,
  messageId,
  rawText,
  referenceDate,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  chatId: number;
  messageId: number;
  rawText: string;
  referenceDate?: Date;
  transactionDate: string;
  userId: string;
}) {
  const parserResult = smartExpenseParser(rawText, { referenceDate });

  if (!parserResult.success) {
    await createTelegramSmartNlpImportLog({
      admin,
      chatId,
      message: parserResult.error,
      messageId,
      parserResult,
      rawText,
      status: "failed",
      userId,
    });

    return buildHelpReply();
  }

  return saveTelegramSmartNlpExpenses({
    admin,
    chatId,
    messageId,
    parserResult,
    rawText,
    transactionDate,
    userId,
  });
}
