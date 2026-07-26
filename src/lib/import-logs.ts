import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ImportLogStatus =
  | "received"
  | "imported"
  | "skipped_duplicate"
  | "skipped_not_receipt"
  | "needs_review"
  | "failed";

export async function createImportLog({
  admin,
  expenseId,
  externalId,
  message,
  rawPayload,
  rawText,
  parsedOutput,
  source,
  status,
  userId,
}: {
  admin: SupabaseClient;
  expenseId?: string | null;
  externalId: string;
  message: string;
  parsedOutput?: unknown;
  rawPayload: Record<string, unknown>;
  rawText?: string | null;
  source: "gmail" | "telegram_ai" | "telegram_nlp" | "telegram_receipt_ocr";
  status: ImportLogStatus;
  userId: string;
}) {
  const { error } = await admin.from("import_logs").insert({
    user_id: userId,
    source,
    status,
    external_id: externalId,
    expense_id: expenseId ?? null,
    message,
    parsed_output: parsedOutput ?? null,
    raw_payload: rawPayload,
    raw_text: rawText ?? null,
  });

  if (error && error.code !== "23505") {
    console.error("Import log insert failed", error);
  }
}
