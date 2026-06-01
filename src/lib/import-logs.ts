import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type ImportLogStatus =
  | "received"
  | "imported"
  | "skipped_duplicate"
  | "needs_review"
  | "failed";

export async function createImportLog({
  admin,
  expenseId,
  externalId,
  message,
  rawPayload,
  source,
  status,
  userId,
}: {
  admin: SupabaseClient;
  expenseId?: string | null;
  externalId: string;
  message: string;
  rawPayload: Record<string, unknown>;
  source: "gmail" | "telegram_receipt_ocr";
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
    raw_payload: rawPayload,
  });

  if (error && error.code !== "23505") {
    console.error("Import log insert failed", error);
  }
}
