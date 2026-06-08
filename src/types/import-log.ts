export type ImportLog = {
  id: string;
  source: "gmail" | "telegram_ai" | "telegram_nlp" | "telegram_receipt_ocr";
  status: "received" | "imported" | "skipped_duplicate" | "needs_review" | "failed";
  message: string | null;
  parsed_output?: unknown;
  raw_text?: string | null;
  created_at: string;
};
