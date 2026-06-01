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
  created_at,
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
    created_at: String(record.created_at),
    category: normalizeCategory(record.category),
  };
}
