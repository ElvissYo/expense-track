import type {
  BudgetAlertType,
  BudgetProgress,
  PlannedExpense,
} from "@/lib/budget/types";
import { getPlannedExpenseDueType } from "@/lib/budget/planned-expenses";

export type ExistingAlertKey = {
  alert_type: BudgetAlertType;
  budget_id: string | null;
  planned_expense_id: string | null;
};

export function getBudgetAlertType(
  budget: Pick<BudgetProgress, "status">,
): BudgetAlertType | null {
  if (budget.status === "over_budget") {
    return "over_budget";
  }

  if (budget.status === "warning") {
    return "threshold_warning";
  }

  return null;
}

export function hasExistingAlert({
  alertType,
  budgetId,
  existingAlerts,
  plannedExpenseId,
}: {
  alertType: BudgetAlertType;
  budgetId?: string | null;
  existingAlerts: ExistingAlertKey[];
  plannedExpenseId?: string | null;
}) {
  return existingAlerts.some(
    (alert) =>
      alert.alert_type === alertType &&
      alert.budget_id === (budgetId ?? null) &&
      alert.planned_expense_id === (plannedExpenseId ?? null),
  );
}

export function buildBudgetAlertMessage(budget: BudgetProgress) {
  if (budget.status === "over_budget") {
    return [
      "Over budget:",
      `${budget.name} sudah melewati batas.`,
      `Budget: Rp${budget.amount.toLocaleString("id-ID")}`,
      `Spent: Rp${budget.spent_amount.toLocaleString("id-ID")}`,
      `Over: Rp${Math.abs(budget.remaining_amount).toLocaleString("id-ID")}.`,
    ].join("\n");
  }

  return [
    "Budget warning:",
    `${budget.name} sudah terpakai Rp${budget.spent_amount.toLocaleString("id-ID")} dari Rp${budget.amount.toLocaleString("id-ID")} (${Math.round(budget.usage_percent)}%).`,
    `Sisa budget: Rp${Math.max(0, budget.remaining_amount).toLocaleString("id-ID")}.`,
  ].join("\n");
}

export function buildPlannedExpenseAlertMessage(
  plannedExpense: Pick<PlannedExpense, "planned_amount" | "title">,
  alertType: "planned_due_today" | "planned_due_tomorrow",
) {
  return [
    "Reminder:",
    alertType === "planned_due_today"
      ? "Hari ini ada planned expense:"
      : "Besok ada planned expense:",
    `${plannedExpense.title} - Rp${plannedExpense.planned_amount.toLocaleString("id-ID")}.`,
  ].join("\n");
}

export function getPlannedAlertType(
  plannedExpense: Pick<PlannedExpense, "planned_date" | "status">,
  referenceDate = new Date(),
) {
  return getPlannedExpenseDueType({ plannedExpense, referenceDate });
}
