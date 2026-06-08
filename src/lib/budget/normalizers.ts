import type {
  BudgetPlan,
  PlannedExpense,
} from "@/lib/budget/types";
import type { Category } from "@/types/expense";

export const budgetPlanSelect = `
  id,
  user_id,
  category_id,
  name,
  amount,
  month,
  year,
  period_type,
  alert_threshold_percent,
  is_active,
  created_at,
  updated_at,
  category:categories (
    id,
    name,
    slug,
    color
  )
`;

export const plannedExpenseSelect = `
  id,
  user_id,
  title,
  planned_amount,
  category_id,
  planned_date,
  month,
  year,
  status,
  linked_expense_id,
  notes,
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

export function normalizeBudgetPlan(value: unknown): BudgetPlan {
  const record = value as Record<string, unknown>;

  return {
    id: String(record.id),
    user_id: String(record.user_id),
    category_id:
      typeof record.category_id === "string" ? record.category_id : null,
    name: String(record.name),
    amount: Number(record.amount),
    month: Number(record.month),
    year: Number(record.year),
    period_type: "monthly",
    alert_threshold_percent: Number(record.alert_threshold_percent),
    is_active: Boolean(record.is_active),
    created_at: String(record.created_at),
    updated_at: String(record.updated_at),
    category: normalizeCategory(record.category),
  };
}

export function normalizePlannedExpense(value: unknown): PlannedExpense {
  const record = value as Record<string, unknown>;

  return {
    id: String(record.id),
    user_id: String(record.user_id),
    title: String(record.title),
    planned_amount: Number(record.planned_amount),
    category_id:
      typeof record.category_id === "string" ? record.category_id : null,
    planned_date: String(record.planned_date),
    month: Number(record.month),
    year: Number(record.year),
    status: record.status as PlannedExpense["status"],
    linked_expense_id:
      typeof record.linked_expense_id === "string"
        ? record.linked_expense_id
        : null,
    notes: typeof record.notes === "string" ? record.notes : null,
    created_at: String(record.created_at),
    updated_at: String(record.updated_at),
    category: normalizeCategory(record.category),
  };
}
