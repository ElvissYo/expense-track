import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getAIParserMetadata,
  type AIParserMetadata,
} from "@/lib/ai/aiClient";
import {
  categoryNameToSlug,
  parseExpenseWithAI,
  parseExpenseWithRuleBasedFallback,
  type ParsedExpense,
} from "@/lib/ai/parseExpenseWithAI";
import { findAvailableCategory } from "@/lib/categories";

function formatRupiah(amount: number) {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

export function shouldUseDedicatedExpenseParser(text: string) {
  const normalized = text.trim().toLowerCase();

  if (!/\d/.test(normalized)) {
    return false;
  }

  if (
    /^(?:hapus|delete|konfirmasi|confirm|abaikan|ignore|budget)\b/i.test(
      normalized,
    )
  ) {
    return false;
  }

  if (/\b(?:harusnya|bukan|ubah|ganti)\b/i.test(normalized)) {
    return false;
  }

  if (
    /\b(?:berapa|total|sisa|apa aja|apa saja|daftar|lihat|tampilkan)\b/i.test(
      normalized,
    ) &&
    /\b(?:budget|transaksi|pengeluaran)\b/i.test(normalized)
  ) {
    return false;
  }

  return true;
}

async function createTelegramExpenseImportLog({
  admin,
  aiError,
  aiMetadata,
  chatId,
  expenseId,
  items,
  message,
  messageId,
  rawText,
  source,
  status,
  userId,
}: {
  admin: SupabaseClient;
  aiError?: string | null;
  aiMetadata?: AIParserMetadata | null;
  chatId: number;
  expenseId?: string | null;
  items?: ParsedExpense[] | null;
  message: string;
  messageId: number;
  rawText: string;
  source: "telegram_ai" | "telegram_nlp";
  status: "needs_review" | "failed";
  userId: string;
}) {
  const { error } = await admin.from("import_logs").insert({
    user_id: userId,
    source,
    status,
    external_id: `telegram:${chatId}:${messageId}:${source}`,
    expense_id: expenseId ?? null,
    message,
    raw_text: rawText,
    parsed_output: items ?? null,
    raw_payload: {
      ai_model: aiMetadata?.model ?? null,
      ai_provider: aiMetadata?.provider ?? null,
      chat_id: chatId,
      message_id: messageId,
      parser: source === "telegram_ai" ? "ai" : "rule-based-fallback",
      error: aiError ?? null,
    },
  });

  if (error && error.code !== "23505") {
    console.error("Telegram expense import log insert failed", error);
  }
}

function buildTelegramAiExpenseSummary(items: ParsedExpense[]) {
  return [
    `Aku mendeteksi ${items.length} pengeluaran:`,
    ...items.map(
      (item, index) =>
        `${index + 1}. ${item.description} - ${formatRupiah(item.amount)} - ${item.category}`,
    ),
    "Status: needs review di dashboard.",
  ].join("\n");
}

async function saveTelegramParsedExpenses({
  admin,
  aiMetadata,
  chatId,
  items,
  messageId,
  rawText,
  source,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  aiMetadata?: AIParserMetadata | null;
  chatId: number;
  items: ParsedExpense[];
  messageId: number;
  rawText: string;
  source: "telegram_ai" | "telegram_nlp";
  transactionDate: string;
  userId: string;
}) {
  const rows = await Promise.all(
    items.map(async (item, index) => {
      const categorySlug = categoryNameToSlug(item.category);
      const category = await findAvailableCategory(admin, userId, categorySlug);

      return {
        user_id: userId,
        amount: item.amount,
        currency: "IDR",
        merchant: item.merchant,
        category_id: category.id,
        description: item.description,
        source,
        status: "needs_review",
        transaction_date: item.transaction_date ?? transactionDate,
        raw_text: rawText,
        external_id: `telegram:${chatId}:${messageId}:${source}:${index}`,
        parser_confidence: item.confidence,
        parsed_items: [item],
        ai_model: source === "telegram_ai" ? aiMetadata?.model ?? null : null,
        ai_provider:
          source === "telegram_ai" ? aiMetadata?.provider ?? null : null,
        original_input_type: "telegram_text",
      };
    }),
  );

  const { data, error } = await admin
    .from("expenses")
    .insert(rows)
    .select("id");

  if (error?.code === "23505") {
    return "Pesan ini sudah pernah diproses.";
  }

  if (error) {
    throw new Error("Telegram AI expense insert failed.");
  }

  await createTelegramExpenseImportLog({
    admin,
    aiMetadata,
    chatId,
    expenseId: data?.[0]?.id ? String(data[0].id) : null,
    items,
    message: `Parsed ${items.length} Telegram expense item(s).`,
    messageId,
    rawText,
    source,
    status: "needs_review",
    userId,
  });

  return buildTelegramAiExpenseSummary(items);
}

export async function processTelegramAiExpenseText({
  admin,
  chatId,
  messageId,
  rawText,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  chatId: number;
  messageId: number;
  rawText: string;
  transactionDate: string;
  userId: string;
}) {
  let aiError: string | null = null;

  try {
    const items = await parseExpenseWithAI(rawText);
    const aiMetadata = getAIParserMetadata();

    return await saveTelegramParsedExpenses({
      admin,
      aiMetadata,
      chatId,
      items,
      messageId,
      rawText,
      source: "telegram_ai",
      transactionDate,
      userId,
    });
  } catch (error) {
    aiError = error instanceof Error ? error.message : "Unknown AI parser error";
    console.error("Telegram AI expense parser failed; using rule-based fallback", error);
  }

  try {
    const items = parseExpenseWithRuleBasedFallback(rawText);

    return await saveTelegramParsedExpenses({
      admin,
      aiMetadata: null,
      chatId,
      items,
      messageId,
      rawText,
      source: "telegram_nlp",
      transactionDate,
      userId,
    });
  } catch (fallbackError) {
    await createTelegramExpenseImportLog({
      admin,
      aiError,
      aiMetadata: null,
      chatId,
      items: null,
      message:
        fallbackError instanceof Error
          ? fallbackError.message
          : "Telegram expense parsing failed.",
      messageId,
      rawText,
      source: "telegram_ai",
      status: "failed",
      userId,
    });

    return "Aku belum bisa membaca pengeluaran ini. Coba tulis contoh: ayam 20k sama cabe 5k";
  }
}
