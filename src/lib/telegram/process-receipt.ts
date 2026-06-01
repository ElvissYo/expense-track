import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { recognizeReceipt } from "@/lib/ocr/ocr-space";
import { parseReceiptText } from "@/lib/parsers/receipt";
import {
  downloadTelegramPhoto,
  selectOcrPhoto,
} from "@/lib/telegram/files";
import type { TelegramPhotoSize } from "@/types/telegram";

type ReceiptPipelineInput = {
  admin: SupabaseClient;
  chatId: number;
  messageId: number;
  photos: TelegramPhotoSize[];
  transactionDate: string;
  userId: string;
};

type FailureStatus = "ocr_failed" | "parser_failed";

function safeErrorMessage(error: unknown) {
  return (error instanceof Error ? error.message : "Unknown receipt error").slice(
    0,
    500,
  );
}

async function findCategory(admin: SupabaseClient, slug: string) {
  const { data, error } = await admin
    .from("categories")
    .select("id, name, slug")
    .eq("slug", slug)
    .is("user_id", null)
    .single();

  if (error) {
    throw new Error(`Seeded category is missing: ${slug}`);
  }

  return data;
}

async function recordFailure({
  admin,
  attachmentUrl,
  externalId,
  rawText,
  reason,
  status,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  attachmentUrl: string | null;
  externalId: string;
  rawText: string | null;
  reason: string;
  status: FailureStatus;
  transactionDate: string;
  userId: string;
}) {
  const otherCategory = await findCategory(admin, "other");
  const { error } = await admin.from("expenses").insert({
    user_id: userId,
    amount: null,
    currency: "IDR",
    category_id: otherCategory.id,
    description:
      status === "ocr_failed"
        ? "Foto struk gagal dibaca OCR"
        : "Total foto struk belum terbaca",
    source: "telegram_receipt_ocr",
    status,
    transaction_date: transactionDate,
    raw_text: rawText,
    external_id: externalId,
    parser_confidence: 0,
    parsed_items: [],
    attachment_url: attachmentUrl,
    original_input_type: "telegram_photo",
    review_notes: reason,
  });

  if (error?.code === "23505") {
    return "Foto struk ini sudah pernah diproses.";
  }

  if (error) {
    console.error("Receipt failure record insert failed", error);
    return "Foto struk belum dapat disimpan. Coba kirim ulang beberapa saat lagi.";
  }

  return status === "ocr_failed"
    ? "OCR foto struk gagal. Item masuk dashboard untuk diperiksa atau diabaikan."
    : "OCR selesai, tetapi total belum terbaca. Item masuk dashboard untuk diperiksa atau diabaikan.";
}

export async function processTelegramReceipt({
  admin,
  chatId,
  messageId,
  photos,
  transactionDate,
  userId,
}: ReceiptPipelineInput) {
  const externalId = `telegram:${chatId}:${messageId}:receipt`;
  const { data: existingExpense, error: duplicateCheckError } = await admin
    .from("expenses")
    .select("id")
    .eq("user_id", userId)
    .eq("source", "telegram_receipt_ocr")
    .eq("external_id", externalId)
    .maybeSingle();

  if (duplicateCheckError) {
    console.error("Receipt duplicate check failed", duplicateCheckError);
    return "Foto struk belum dapat diproses. Coba lagi beberapa saat lagi.";
  }

  if (existingExpense) {
    return "Foto struk ini sudah pernah diproses.";
  }

  let attachmentUrl: string | null = null;
  let downloadedFile:
    | Awaited<ReturnType<typeof downloadTelegramPhoto>>
    | undefined;

  try {
    const selectedPhoto = selectOcrPhoto(photos);

    if (!selectedPhoto) {
      throw new Error("No Telegram photo fits the OCR free-tier 1 MB limit.");
    }

    downloadedFile = await downloadTelegramPhoto(selectedPhoto.file_id);
    const safeFileId = selectedPhoto.file_unique_id.replace(/[^a-zA-Z0-9_-]/g, "");
    const storagePath = `${userId}/telegram/${chatId}-${messageId}-${safeFileId}.${downloadedFile.extension}`;
    const bucket = process.env.SUPABASE_STORAGE_BUCKET ?? "receipts";
    const { error: uploadError } = await admin.storage
      .from(bucket)
      .upload(storagePath, downloadedFile.arrayBuffer, {
        contentType: downloadedFile.contentType,
        upsert: false,
      });

    if (uploadError) {
      throw new Error("Private receipt upload failed.");
    }

    attachmentUrl = storagePath;
  } catch (error) {
    return recordFailure({
      admin,
      attachmentUrl,
      externalId,
      rawText: null,
      reason: safeErrorMessage(error),
      status: "ocr_failed",
      transactionDate,
      userId,
    });
  }

  let rawText: string;

  try {
    rawText = await recognizeReceipt(
      downloadedFile.arrayBuffer,
      downloadedFile.contentType,
      downloadedFile.extension,
    );
  } catch (error) {
    return recordFailure({
      admin,
      attachmentUrl,
      externalId,
      rawText: null,
      reason: safeErrorMessage(error),
      status: "ocr_failed",
      transactionDate,
      userId,
    });
  }

  const parsedReceipt = parseReceiptText(rawText);

  if (!parsedReceipt.success) {
    return recordFailure({
      admin,
      attachmentUrl,
      externalId,
      rawText,
      reason: parsedReceipt.error,
      status: "parser_failed",
      transactionDate,
      userId,
    });
  }

  const category = await findCategory(admin, parsedReceipt.data.categorySlug);
  const { error } = await admin.from("expenses").insert({
    user_id: userId,
    amount: parsedReceipt.data.amount,
    currency: "IDR",
    merchant: parsedReceipt.data.merchant,
    category_id: category.id,
    description: `Receipt OCR: ${parsedReceipt.data.merchant ?? "Unknown merchant"}`,
    source: "telegram_receipt_ocr",
    status: "needs_review",
    transaction_date: parsedReceipt.data.transactionDate ?? transactionDate,
    raw_text: rawText,
    external_id: externalId,
    parser_confidence: parsedReceipt.data.parserConfidence,
    parsed_items: [],
    attachment_url: attachmentUrl,
    original_input_type: "telegram_photo",
  });

  if (error?.code === "23505") {
    return "Foto struk ini sudah pernah diproses.";
  }

  if (error) {
    console.error("Receipt expense insert failed", error);
    return "Hasil OCR belum dapat disimpan. Coba kirim ulang beberapa saat lagi.";
  }

  return [
    "Struk masuk antrean review:",
    `- Merchant: ${parsedReceipt.data.merchant ?? "Belum terbaca"}`,
    `- Total: Rp${parsedReceipt.data.amount.toLocaleString("id-ID")}`,
    `- Kategori: ${category.name}`,
    "",
    "Buka dashboard untuk konfirmasi atau abaikan.",
  ].join("\n");
}
