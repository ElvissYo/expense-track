import { describe, expect, it } from "vitest";
import {
  getBudgetAlertType,
  getPlannedAlertType,
  hasExistingAlert,
} from "@/lib/budget/budget-alerts";
import {
  calculateBudgetOverview,
  calculateBudgetUsage,
  filterExpensesForPeriod,
} from "@/lib/budget/budget-calculations";
import { buildActualExpenseFromPlan } from "@/lib/budget/planned-expenses";
import type {
  BudgetPlan,
  BudgetProgress,
  PlannedExpense,
} from "@/lib/budget/types";

const foodCategory = {
  color: "#f97316",
  id: "10000000-0000-4000-8000-000000000001",
  name: "Food & Beverage",
  slug: "food-beverage",
};

function makeBudget(overrides: Partial<BudgetPlan> = {}): BudgetPlan {
  return {
    alert_threshold_percent: 80,
    amount: 300_000,
    category: foodCategory,
    category_id: foodCategory.id,
    created_at: "2026-06-01T00:00:00.000Z",
    id: "20000000-0000-4000-8000-000000000001",
    is_active: true,
    month: 6,
    name: "Food & Beverage",
    period_type: "monthly",
    updated_at: "2026-06-01T00:00:00.000Z",
    user_id: "30000000-0000-4000-8000-000000000001",
    year: 2026,
    ...overrides,
  };
}

function makePlan(overrides: Partial<PlannedExpense> = {}): PlannedExpense {
  return {
    category: foodCategory,
    category_id: foodCategory.id,
    created_at: "2026-06-01T00:00:00.000Z",
    id: "40000000-0000-4000-8000-000000000001",
    linked_expense_id: null,
    month: 6,
    notes: null,
    planned_amount: 300_000,
    planned_date: "2026-06-08",
    status: "planned",
    title: "Internet bill",
    updated_at: "2026-06-01T00:00:00.000Z",
    user_id: "30000000-0000-4000-8000-000000000001",
    year: 2026,
    ...overrides,
  };
}

describe("budget planning calculations", () => {
  it("marks Rp300.000 budget with Rp250.000 spent as warning", () => {
    expect(
      calculateBudgetUsage({
        amount: 300_000,
        spentAmount: 250_000,
        thresholdPercent: 80,
      }),
    ).toMatchObject({
      remaining_amount: 50_000,
      status: "warning",
      usage_percent: 83.33,
    });
  });

  it("marks spending above the budget as over budget", () => {
    expect(
      calculateBudgetUsage({
        amount: 300_000,
        spentAmount: 350_000,
        thresholdPercent: 80,
      }),
    ).toMatchObject({
      remaining_amount: -50_000,
      status: "over_budget",
      usage_percent: 116.67,
    });
  });

  it("marks low spending as safe", () => {
    expect(
      calculateBudgetUsage({
        amount: 300_000,
        spentAmount: 100_000,
        thresholdPercent: 80,
      }).status,
    ).toBe("safe");
  });

  it("does not count ignored expenses", () => {
    const overview = calculateBudgetOverview({
      budgets: [makeBudget()],
      expenses: [
        {
          amount: 250_000,
          category_id: foodCategory.id,
          status: "ignored",
          transaction_date: "2026-06-05",
        },
      ],
      month: 6,
      year: 2026,
    });

    expect(overview.categories[0].spent_amount).toBe(0);
  });

  it("counts needs_review expenses for the MVP", () => {
    const overview = calculateBudgetOverview({
      budgets: [makeBudget()],
      expenses: [
        {
          amount: 250_000,
          category_id: foodCategory.id,
          status: "needs_review",
          transaction_date: "2026-06-05",
        },
      ],
      month: 6,
      year: 2026,
    });

    expect(overview.categories[0]).toMatchObject({
      spent_amount: 250_000,
      status: "warning",
    });
  });

  it("filters expenses by the selected month and year", () => {
    const filtered = filterExpensesForPeriod({
      expenses: [
        {
          amount: 10_000,
          category_id: foodCategory.id,
          status: "confirmed",
          transaction_date: "2026-06-30",
        },
        {
          amount: 20_000,
          category_id: foodCategory.id,
          status: "confirmed",
          transaction_date: "2026-07-01",
        },
      ],
      month: 6,
      year: 2026,
    });

    expect(filtered).toHaveLength(1);
    expect(filtered[0].amount).toBe(10_000);
  });
});

describe("budget alert decisions", () => {
  it("returns threshold_warning for a warning budget", () => {
    const progress = {
      ...makeBudget(),
      ...calculateBudgetUsage({
        amount: 300_000,
        spentAmount: 250_000,
        thresholdPercent: 80,
      }),
    } satisfies BudgetProgress;

    expect(getBudgetAlertType(progress)).toBe("threshold_warning");
  });

  it("returns over_budget for an exceeded budget", () => {
    const progress = {
      ...makeBudget(),
      ...calculateBudgetUsage({
        amount: 300_000,
        spentAmount: 350_000,
        thresholdPercent: 80,
      }),
    } satisfies BudgetProgress;

    expect(getBudgetAlertType(progress)).toBe("over_budget");
  });

  it("deduplicates a warning alert for the same budget", () => {
    expect(
      hasExistingAlert({
        alertType: "threshold_warning",
        budgetId: makeBudget().id,
        existingAlerts: [
          {
            alert_type: "threshold_warning",
            budget_id: makeBudget().id,
            planned_expense_id: null,
          },
        ],
      }),
    ).toBe(true);
  });

  it("deduplicates an over-budget alert for the same budget", () => {
    expect(
      hasExistingAlert({
        alertType: "over_budget",
        budgetId: makeBudget().id,
        existingAlerts: [
          {
            alert_type: "over_budget",
            budget_id: makeBudget().id,
            planned_expense_id: null,
          },
        ],
      }),
    ).toBe(true);
  });
});

describe("planned expense alerts and conversion", () => {
  const referenceDate = new Date("2026-06-08T02:00:00.000Z");

  it("creates a due-today alert", () => {
    expect(getPlannedAlertType(makePlan(), referenceDate)).toBe(
      "planned_due_today",
    );
  });

  it("creates a due-tomorrow alert", () => {
    expect(
      getPlannedAlertType(
        makePlan({ planned_date: "2026-06-09" }),
        referenceDate,
      ),
    ).toBe("planned_due_tomorrow");
  });

  it("does not alert for a completed plan", () => {
    expect(
      getPlannedAlertType(makePlan({ status: "completed" }), referenceDate),
    ).toBeNull();
  });

  it("builds a confirmed manual expense when converting a plan", () => {
    expect(buildActualExpenseFromPlan(makePlan())).toEqual({
      amount: 300_000,
      category_id: foodCategory.id,
      currency: "IDR",
      description: "Internet bill",
      original_input_type: "manual_form",
      source: "manual",
      status: "confirmed",
      transaction_date: "2026-06-08",
    });
  });
});
