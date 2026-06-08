export type ExpenseStatus =
  | "confirmed"
  | "needs_review"
  | "ignored"
  | "ocr_failed"
  | "parser_failed";

export type ExpenseSource =
  | "manual"
  | "telegram_command"
  | "telegram_nlp"
  | "telegram_ai"
  | "whatsapp_ai"
  | "telegram_receipt_ocr"
  | "gmail";

export type Category = {
  id: string;
  name: string;
  slug: string;
  color: string;
};

export type Expense = {
  id: string;
  amount: number | null;
  currency: string;
  merchant: string | null;
  category_id: string | null;
  description: string | null;
  source: ExpenseSource;
  status: ExpenseStatus;
  transaction_date: string;
  raw_text: string | null;
  external_id: string | null;
  parser_confidence: number | null;
  parsed_items: unknown[] | null;
  review_notes: string | null;
  created_at: string;
  updated_at: string;
  category: Category | null;
};
