import type { Category } from "@/types/expense";

export type BudgetStatus = "safe" | "warning" | "over_budget";

export type BudgetPlan = {
  id: string;
  user_id: string;
  category_id: string | null;
  name: string;
  amount: number;
  month: number;
  year: number;
  period_type: "monthly";
  alert_threshold_percent: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  category: Category | null;
};

export type PlannedExpenseStatus = "planned" | "completed" | "cancelled";

export type PlannedExpense = {
  id: string;
  user_id: string;
  title: string;
  planned_amount: number;
  category_id: string | null;
  planned_date: string;
  month: number;
  year: number;
  status: PlannedExpenseStatus;
  linked_expense_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  category: Category | null;
};

export type BudgetProgress = BudgetPlan & {
  spent_amount: number;
  remaining_amount: number;
  usage_percent: number;
  status: BudgetStatus;
};

export type BudgetOverviewData = {
  global: BudgetProgress | null;
  categories: BudgetProgress[];
  total_budget: number;
  total_spent: number;
  remaining_budget: number;
  usage_percent: number;
  status: BudgetStatus;
  insights: string[];
};

export type BudgetAlertType =
  | "threshold_warning"
  | "over_budget"
  | "planned_due_today"
  | "planned_due_tomorrow";
