import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { currentMonthDate, monthDateRange } from "@/lib/ai/date-resolver";
import { calculateBudgetProgress } from "@/lib/budgets/calculations";
import { findAvailableCategory } from "@/lib/categories";

type BudgetRow = {
  id: string;
  category_id: string;
  month: string;
  limit_amount: number | string;
  currency: string;
  alert_threshold: number | string;
  category:
    | { id: string; name: string; slug: string }
    | Array<{ id: string; name: string; slug: string }>
    | null;
};

function normalizeCategory(
  value: BudgetRow["category"],
): { id: string; name: string; slug: string } | null {
  const category = Array.isArray(value) ? value[0] : value;
  return category ?? null;
}

export function formatRupiah(amount: number) {
  return `Rp${amount.toLocaleString("id-ID")}`;
}

export async function createOrUpdateMonthlyBudget({
  admin,
  alertThreshold = 0.8,
  categorySlug,
  currency = "IDR",
  limitAmount,
  month = currentMonthDate(),
  userId,
}: {
  admin: SupabaseClient;
  alertThreshold?: number;
  categorySlug: string;
  currency?: string;
  limitAmount: number;
  month?: string;
  userId: string;
}) {
  const category = await findAvailableCategory(admin, userId, categorySlug);
  const { data, error } = await admin
    .from("budgets")
    .upsert(
      {
        user_id: userId,
        category_id: category.id,
        month,
        limit_amount: limitAmount,
        currency,
        alert_threshold: alertThreshold,
      },
      { onConflict: "user_id,category_id,month" },
    )
    .select("id, category_id, month, limit_amount, currency, alert_threshold")
    .single();

  if (error || !data) {
    throw new Error("Budget upsert failed.");
  }

  return {
    ...data,
    alert_threshold: Number(data.alert_threshold),
    category,
    limit_amount: Number(data.limit_amount),
  };
}

export async function deleteMonthlyBudget({
  admin,
  budgetId,
  userId,
}: {
  admin: SupabaseClient;
  budgetId: string;
  userId: string;
}) {
  const { data, error } = await admin
    .from("budgets")
    .delete()
    .eq("id", budgetId)
    .eq("user_id", userId)
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error("Budget delete failed.");
  }

  return Boolean(data);
}

export async function findMonthlyBudget({
  admin,
  categorySlug,
  month = currentMonthDate(),
  userId,
}: {
  admin: SupabaseClient;
  categorySlug: string;
  month?: string;
  userId: string;
}) {
  const category = await findAvailableCategory(admin, userId, categorySlug);
  const { data, error } = await admin
    .from("budgets")
    .select("id, category_id, month, limit_amount, currency, alert_threshold")
    .eq("user_id", userId)
    .eq("category_id", category.id)
    .eq("month", month)
    .maybeSingle();

  if (error) {
    throw new Error("Budget query failed.");
  }

  return data
    ? {
        ...data,
        alert_threshold: Number(data.alert_threshold),
        category,
        limit_amount: Number(data.limit_amount),
      }
    : null;
}

export async function getMonthlyBudgetProgress({
  admin,
  categorySlug,
  month = currentMonthDate(),
  userId,
}: {
  admin: SupabaseClient;
  categorySlug?: string;
  month?: string;
  userId: string;
}) {
  const { data, error } = await admin
    .from("budgets")
    .select(
      `
        id,
        category_id,
        month,
        limit_amount,
        currency,
        alert_threshold,
        category:categories (id, name, slug)
      `,
    )
    .eq("user_id", userId)
    .eq("month", month);

  if (error) {
    throw new Error("Budget progress query failed.");
  }

  const budgets = ((data ?? []) as BudgetRow[])
    .map((budget) => ({
      ...budget,
      alert_threshold: Number(budget.alert_threshold),
      category: normalizeCategory(budget.category),
      limit_amount: Number(budget.limit_amount),
    }))
    .filter((budget) => !categorySlug || budget.category?.slug === categorySlug);
  const { dateFrom, dateTo } = monthDateRange(month);
  const categoryIds = budgets.map((budget) => budget.category_id);

  if (categoryIds.length === 0) {
    return [];
  }

  const expenses: Array<{ amount: number | string | null; category_id: string | null }> = [];
  const pageSize = 1000;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error: expenseError } = await admin
      .from("expenses")
      .select("amount, category_id")
      .eq("user_id", userId)
      .eq("status", "confirmed")
      .gte("transaction_date", dateFrom)
      .lte("transaction_date", dateTo)
      .in("category_id", categoryIds)
      .range(offset, offset + pageSize - 1);

    if (expenseError) {
      throw new Error("Budget expense query failed.");
    }

    expenses.push(...(data ?? []));

    if ((data ?? []).length < pageSize) {
      break;
    }
  }

  const spentByCategory = new Map<string, number>();

  for (const expense of expenses) {
    if (expense.category_id && expense.amount !== null) {
      spentByCategory.set(
        expense.category_id,
        (spentByCategory.get(expense.category_id) ?? 0) + Number(expense.amount),
      );
    }
  }

  return budgets.map((budget) => ({
    ...budget,
    ...calculateBudgetProgress({
      alertThreshold: budget.alert_threshold,
      limitAmount: budget.limit_amount,
      spentAmount: spentByCategory.get(budget.category_id) ?? 0,
    }),
  }));
}
