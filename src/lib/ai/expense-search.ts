import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ExpenseSearchFilters } from "@/lib/ai/schemas";
import { findAvailableCategory } from "@/lib/categories";

export type ExpenseSearchResult = {
  id: string;
  amount: number | null;
  currency: string;
  merchant: string | null;
  description: string | null;
  source: string;
  status: string;
  transaction_date: string;
  category:
    | { id: string; name: string; slug: string }
    | Array<{ id: string; name: string; slug: string }>
    | null;
};

function normalizeText(value: string | null) {
  return (value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function relevanceScore(expense: ExpenseSearchResult, searchText: string) {
  if (!searchText) {
    return 0;
  }

  const merchant = normalizeText(expense.merchant);
  const description = normalizeText(expense.description);
  const combined = `${merchant} ${description}`.trim();
  let score = 0;

  if (merchant === searchText || description === searchText) {
    score += 10;
  }

  if (merchant.includes(searchText) || description.includes(searchText)) {
    score += 5;
  }

  for (const token of searchText.split(" ")) {
    if (token && combined.includes(token)) {
      score += 1;
    }
  }

  return score;
}

function categoryName(expense: ExpenseSearchResult) {
  const category = Array.isArray(expense.category)
    ? expense.category[0]
    : expense.category;
  return category?.name ?? "Tanpa kategori";
}

export function formatExpenseCandidate(expense: ExpenseSearchResult) {
  const label = expense.merchant ?? expense.description ?? "Tanpa deskripsi";
  const amount =
    expense.amount === null
      ? "nominal belum terbaca"
      : `Rp${expense.amount.toLocaleString("id-ID")}`;

  return `${label} - ${amount} (${categoryName(expense)}, ${expense.transaction_date})`;
}

async function fetchExpensePage({
  admin,
  categoryId,
  filters,
  offset,
  pageSize,
  userId,
}: {
  admin: SupabaseClient;
  categoryId: string | null;
  filters: ExpenseSearchFilters;
  offset: number;
  pageSize: number;
  userId: string;
}) {
  let query = admin
    .from("expenses")
    .select(
      `
        id,
        amount,
        currency,
        merchant,
        description,
        source,
        status,
        transaction_date,
        category:categories (id, name, slug)
      `,
    )
    .eq("user_id", userId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .range(offset, offset + pageSize - 1);

  if (filters.amount !== null) {
    query = query.eq("amount", filters.amount);
  }

  if (filters.source !== null) {
    query = query.eq("source", filters.source);
  }

  if (filters.status !== null) {
    query = query.eq("status", filters.status);
  }

  if (filters.date_from !== null) {
    query = query.gte("transaction_date", filters.date_from);
  }

  if (filters.date_to !== null) {
    query = query.lte("transaction_date", filters.date_to);
  }

  if (categoryId !== null) {
    query = query.eq("category_id", categoryId);
  }

  const { data, error } = await query;

  if (error) {
    throw new Error("Expense search failed.");
  }

  return ((data ?? []) as ExpenseSearchResult[]).map((expense) => ({
    ...expense,
    amount: expense.amount === null ? null : Number(expense.amount),
  }));
}

async function resolveCategoryId({
  admin,
  filters,
  userId,
}: {
  admin: SupabaseClient;
  filters: ExpenseSearchFilters;
  userId: string;
}) {
  if (filters.category_slug === null) {
    return null;
  }

  const category = await findAvailableCategory(
    admin,
    userId,
    filters.category_slug,
  );
  return category.id;
}

function rankExpenses(
  expenses: ExpenseSearchResult[],
  filters: ExpenseSearchFilters,
) {
  const searchText = normalizeText(filters.merchant ?? filters.query);

  return expenses
    .map((expense) => ({
      expense,
      score: relevanceScore(expense, searchText),
    }))
    .filter(({ score }) => !searchText || score > 0)
    .sort((left, right) => right.score - left.score)
    .map(({ expense }) => expense);
}

export async function searchExpenses({
  admin,
  filters,
  limit = 10,
  userId,
}: {
  admin: SupabaseClient;
  filters: ExpenseSearchFilters;
  limit?: number;
  userId: string;
}) {
  const categoryId = await resolveCategoryId({ admin, filters, userId });
  const expenses = await fetchExpensePage({
    admin,
    categoryId,
    filters,
    offset: 0,
    pageSize: Math.min(Math.max(limit * 20, 100), 1000),
    userId,
  });

  return rankExpenses(expenses, filters).slice(0, limit);
}

export async function searchAllExpenses({
  admin,
  filters,
  userId,
}: {
  admin: SupabaseClient;
  filters: ExpenseSearchFilters;
  userId: string;
}) {
  const categoryId = await resolveCategoryId({ admin, filters, userId });
  const pageSize = 1000;
  const expenses: ExpenseSearchResult[] = [];

  for (let offset = 0; ; offset += pageSize) {
    const page = await fetchExpensePage({
      admin,
      categoryId,
      filters,
      offset,
      pageSize,
      userId,
    });
    expenses.push(...page);

    if (page.length < pageSize) {
      break;
    }
  }

  return rankExpenses(expenses, filters);
}
