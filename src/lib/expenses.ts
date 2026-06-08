import type { Category, Expense } from "@/types/expense";

export const expenseSelect = `
  id,
  amount,
  currency,
  merchant,
  category_id,
  description,
  source,
  status,
  transaction_date,
  raw_text,
  external_id,
  parser_confidence,
  parsed_items,
  review_notes,
  created_at,
  updated_at,
  category:categories (
    id,
    name,
    slug,
    color
  )
`;

function normalizeCategory(value: unknown): Category | null {
  const category = Array.isArray(value) ? value[0] : value;

  if (!category || typeof category !== "object") {
    return null;
  }

  const record = category as Record<string, unknown>;

  if (
    typeof record.id !== "string" ||
    typeof record.name !== "string" ||
    typeof record.slug !== "string" ||
    typeof record.color !== "string"
  ) {
    return null;
  }

  return {
    id: record.id,
    name: record.name,
    slug: record.slug,
    color: record.color,
  };
}

export function normalizeExpense(value: unknown): Expense {
  const record = value as Record<string, unknown>;

  return {
    id: String(record.id),
    amount: record.amount === null ? null : Number(record.amount),
    currency: String(record.currency),
    merchant: typeof record.merchant === "string" ? record.merchant : null,
    category_id:
      typeof record.category_id === "string" ? record.category_id : null,
    description:
      typeof record.description === "string" ? record.description : null,
    source: record.source as Expense["source"],
    status: record.status as Expense["status"],
    transaction_date: String(record.transaction_date),
    raw_text: typeof record.raw_text === "string" ? record.raw_text : null,
    external_id:
      typeof record.external_id === "string" ? record.external_id : null,
    parser_confidence:
      record.parser_confidence === null || record.parser_confidence === undefined
        ? null
        : Number(record.parser_confidence),
    parsed_items: Array.isArray(record.parsed_items)
      ? record.parsed_items
      : null,
    review_notes:
      typeof record.review_notes === "string" ? record.review_notes : null,
    created_at: String(record.created_at),
    updated_at: String(record.updated_at),
    category: normalizeCategory(record.category),
  };
}
