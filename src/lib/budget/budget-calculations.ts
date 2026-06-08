import type {
  BudgetOverviewData,
  BudgetPlan,
  BudgetProgress,
  BudgetStatus,
} from "@/lib/budget/types";

export type SpendingExpense = {
  amount: number | null;
  category_id: string | null;
  status: string;
  transaction_date: string;
};

export const DEFAULT_INCLUDED_EXPENSE_STATUSES = [
  "confirmed",
  "needs_review",
] as const;

export function getBudgetStatus({
  thresholdPercent,
  usagePercent,
}: {
  thresholdPercent: number;
  usagePercent: number;
}): BudgetStatus {
  if (usagePercent > 100) {
    return "over_budget";
  }

  if (usagePercent >= thresholdPercent) {
    return "warning";
  }

  return "safe";
}

export function calculateBudgetUsage({
  amount,
  spentAmount,
  thresholdPercent,
}: {
  amount: number;
  spentAmount: number;
  thresholdPercent: number;
}) {
  const usagePercent =
    amount > 0 ? Number(((spentAmount / amount) * 100).toFixed(2)) : 0;

  return {
    spent_amount: spentAmount,
    remaining_amount: amount - spentAmount,
    usage_percent: usagePercent,
    status: getBudgetStatus({ thresholdPercent, usagePercent }),
  };
}

export function filterExpensesForPeriod({
  expenses,
  includedStatuses = DEFAULT_INCLUDED_EXPENSE_STATUSES,
  month,
  year,
}: {
  expenses: SpendingExpense[];
  includedStatuses?: readonly string[];
  month: number;
  year: number;
}) {
  const monthPrefix = `${year}-${String(month).padStart(2, "0")}-`;

  return expenses.filter(
    (expense) =>
      expense.amount !== null &&
      includedStatuses.includes(expense.status) &&
      expense.transaction_date.startsWith(monthPrefix),
  );
}

export function calculateBudgetOverview({
  budgets,
  expenses,
  month,
  year,
}: {
  budgets: BudgetPlan[];
  expenses: SpendingExpense[];
  month: number;
  year: number;
}): BudgetOverviewData {
  const periodExpenses = filterExpensesForPeriod({
    expenses,
    month,
    year,
  });
  const totalSpent = periodExpenses.reduce(
    (sum, expense) => sum + (expense.amount ?? 0),
    0,
  );
  const activeBudgets = budgets.filter(
    (budget) =>
      budget.is_active && budget.month === month && budget.year === year,
  );

  const progress = activeBudgets.map<BudgetProgress>((budget) => {
    const spentAmount =
      budget.category_id === null
        ? totalSpent
        : periodExpenses
            .filter((expense) => expense.category_id === budget.category_id)
            .reduce((sum, expense) => sum + (expense.amount ?? 0), 0);

    return {
      ...budget,
      ...calculateBudgetUsage({
        amount: budget.amount,
        spentAmount,
        thresholdPercent: budget.alert_threshold_percent,
      }),
    };
  });
  const global = progress.find((budget) => budget.category_id === null) ?? null;
  const categories = progress.filter((budget) => budget.category_id !== null);
  const totalBudget =
    global?.amount ??
    categories.reduce((sum, budget) => sum + budget.amount, 0);
  const summary = calculateBudgetUsage({
    amount: totalBudget,
    spentAmount: totalSpent,
    thresholdPercent: global?.alert_threshold_percent ?? 80,
  });

  const insights = categories
    .filter((budget) => budget.status !== "safe")
    .map((budget) =>
      budget.status === "over_budget"
        ? `${budget.name} melewati budget sebesar Rp${Math.abs(budget.remaining_amount).toLocaleString("id-ID")}.`
        : `${budget.name} sudah memakai ${Math.round(budget.usage_percent)}% dari budget bulan ini.`,
    );

  if (global && global.remaining_amount >= 0) {
    insights.unshift(
      `Masih ada Rp${global.remaining_amount.toLocaleString("id-ID")} dari total budget bulan ini.`,
    );
  }

  return {
    global,
    categories,
    total_budget: totalBudget,
    total_spent: totalSpent,
    remaining_budget: summary.remaining_amount,
    usage_percent: summary.usage_percent,
    status: summary.status,
    insights,
  };
}
