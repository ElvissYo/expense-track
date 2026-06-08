"use client";

import {
  CalendarPlus,
  CircleDollarSign,
  LoaderCircle,
  Plus,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  BudgetPlanForm,
  type BudgetPlanPayload,
} from "@/components/dashboard/budget-plan-form";
import { BudgetAlertPreview } from "@/components/dashboard/budget-alert-preview";
import { BudgetProgressList } from "@/components/dashboard/budget-progress-list";
import {
  PlannedExpenseForm,
  type PlannedExpensePayload,
} from "@/components/dashboard/planned-expense-form";
import { PlannedExpenses } from "@/components/dashboard/planned-expenses";
import {
  calculateBudgetOverview,
  type SpendingExpense,
} from "@/lib/budget/budget-calculations";
import type {
  BudgetPlan,
  PlannedExpense,
} from "@/lib/budget/types";
import { formatCurrency } from "@/lib/formatters";
import type { Category, Expense } from "@/types/expense";

type BudgetOverviewProps = {
  categories: Category[];
  expenses: Expense[];
  onExpenseCreated: (expense: Expense) => void;
  selectedMonth: Date;
};

type ApiPayload = {
  budget?: BudgetPlan;
  budget_expenses?: SpendingExpense[];
  budgets?: BudgetPlan[];
  error?: string;
  expense?: Expense;
  planned_expense?: PlannedExpense;
  planned_expenses?: PlannedExpense[];
};

async function readPayload(response: Response) {
  const payload = (await response.json().catch(() => ({}))) as ApiPayload;

  if (!response.ok) {
    throw new Error(payload.error ?? "Request gagal diproses.");
  }

  return payload;
}

export function BudgetOverview({
  categories,
  expenses,
  onExpenseCreated,
  selectedMonth,
}: BudgetOverviewProps) {
  const month = selectedMonth.getMonth() + 1;
  const year = selectedMonth.getFullYear();
  const [budgets, setBudgets] = useState<BudgetPlan[]>([]);
  const [budgetExpenses, setBudgetExpenses] = useState<SpendingExpense[]>([]);
  const [plannedExpenses, setPlannedExpenses] = useState<PlannedExpense[]>([]);
  const [editingBudget, setEditingBudget] = useState<BudgetPlan | null>(null);
  const [editingPlan, setEditingPlan] = useState<PlannedExpense | null>(null);
  const [isBudgetFormOpen, setIsBudgetFormOpen] = useState(false);
  const [isPlanFormOpen, setIsPlanFormOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadPlanner() {
      setIsLoading(true);
      setLoadError(null);

      try {
        const query = `month=${month}&year=${year}`;
        const [budgetResponse, planResponse] = await Promise.all([
          fetch(`/api/budgets?${query}`, { signal: controller.signal }),
          fetch(`/api/planned-expenses?${query}`, {
            signal: controller.signal,
          }),
        ]);
        const [budgetPayload, planPayload] = await Promise.all([
          readPayload(budgetResponse),
          readPayload(planResponse),
        ]);
        setBudgets(budgetPayload.budgets ?? []);
        setBudgetExpenses(budgetPayload.budget_expenses ?? []);
        setPlannedExpenses(planPayload.planned_expenses ?? []);
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") {
          return;
        }
        setLoadError(
          error instanceof Error
            ? error.message
            : "Budget planner gagal dimuat.",
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    void loadPlanner();
    return () => controller.abort();
  }, [expenses, month, year]);

  const overview = useMemo(
    () =>
      calculateBudgetOverview({
        budgets,
        expenses: budgetExpenses,
        month,
        year,
      }),
    [budgetExpenses, budgets, month, year],
  );

  function openBudgetForm(budget: BudgetPlan | null = null) {
    setEditingBudget(budget);
    setFormError(null);
    setIsBudgetFormOpen(true);
  }

  function openPlanForm(plan: PlannedExpense | null = null) {
    setEditingPlan(plan);
    setFormError(null);
    setIsPlanFormOpen(true);
  }

  async function saveBudget(payload: BudgetPlanPayload) {
    setIsSaving(true);
    setFormError(null);

    try {
      const response = await fetch(
        editingBudget ? `/api/budgets/${editingBudget.id}` : "/api/budgets",
        {
          method: editingBudget ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await readPayload(response);

      if (!data.budget) {
        throw new Error("Response budget tidak lengkap.");
      }

      setBudgets((current) =>
        editingBudget
          ? current.map((item) =>
              item.id === data.budget?.id ? data.budget : item,
            )
          : [...current, data.budget!],
      );
      setIsBudgetFormOpen(false);
      setEditingBudget(null);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Budget gagal disimpan.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function updateBudget(
    budget: BudgetPlan,
    patch: Partial<BudgetPlanPayload>,
  ) {
    const payload: BudgetPlanPayload = {
      alert_threshold_percent: budget.alert_threshold_percent,
      amount: budget.amount,
      category_id: budget.category_id,
      is_active: budget.is_active,
      month: budget.month,
      name: budget.name,
      period_type: "monthly",
      year: budget.year,
      ...patch,
    };
    const response = await fetch(`/api/budgets/${budget.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await readPayload(response);

    if (data.budget) {
      setBudgets((current) =>
        current.map((item) =>
          item.id === data.budget?.id ? data.budget : item,
        ),
      );
    }
  }

  async function deleteBudget(budget: BudgetPlan) {
    if (!window.confirm(`Hapus budget "${budget.name}"?`)) {
      return;
    }

    try {
      await readPayload(
        await fetch(`/api/budgets/${budget.id}`, { method: "DELETE" }),
      );
      setBudgets((current) =>
        current.filter((item) => item.id !== budget.id),
      );
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Budget gagal dihapus.",
      );
    }
  }

  async function savePlannedExpense(payload: PlannedExpensePayload) {
    setIsSaving(true);
    setFormError(null);

    try {
      const response = await fetch(
        editingPlan
          ? `/api/planned-expenses/${editingPlan.id}`
          : "/api/planned-expenses",
        {
          method: editingPlan ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const data = await readPayload(response);

      if (!data.planned_expense) {
        throw new Error("Response rencana tidak lengkap.");
      }

      setPlannedExpenses((current) => {
        const withoutSavedPlan = current.filter(
          (item) => item.id !== data.planned_expense?.id,
        );

        if (
          data.planned_expense?.month !== month ||
          data.planned_expense.year !== year
        ) {
          return withoutSavedPlan;
        }

        return [...withoutSavedPlan, data.planned_expense].sort((a, b) =>
          a.planned_date.localeCompare(b.planned_date),
        );
      });
      setIsPlanFormOpen(false);
      setEditingPlan(null);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Rencana gagal disimpan.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function updatePlanStatus(
    plan: PlannedExpense,
    status: PlannedExpense["status"],
  ) {
    setProcessingId(plan.id);

    try {
      const response = await fetch(`/api/planned-expenses/${plan.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category_id: plan.category_id,
          notes: plan.notes,
          planned_amount: plan.planned_amount,
          planned_date: plan.planned_date,
          status,
          title: plan.title,
        }),
      });
      const data = await readPayload(response);

      if (data.planned_expense) {
        setPlannedExpenses((current) =>
          current.map((item) =>
            item.id === data.planned_expense?.id
              ? data.planned_expense
              : item,
          ),
        );
      }
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Status gagal diperbarui.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function convertPlan(plan: PlannedExpense) {
    setProcessingId(plan.id);

    try {
      const data = await readPayload(
        await fetch(`/api/planned-expenses/${plan.id}/complete`, {
          method: "POST",
        }),
      );

      if (!data.planned_expense || !data.expense) {
        throw new Error("Response konversi tidak lengkap.");
      }

      setPlannedExpenses((current) =>
        current.map((item) =>
          item.id === data.planned_expense?.id
            ? data.planned_expense
            : item,
        ),
      );
      onExpenseCreated(data.expense);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Rencana gagal dikonversi.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  async function deletePlan(plan: PlannedExpense) {
    if (!window.confirm(`Hapus rencana "${plan.title}"?`)) {
      return;
    }

    setProcessingId(plan.id);

    try {
      await readPayload(
        await fetch(`/api/planned-expenses/${plan.id}`, {
          method: "DELETE",
        }),
      );
      setPlannedExpenses((current) =>
        current.filter((item) => item.id !== plan.id),
      );
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Rencana gagal dihapus.",
      );
    } finally {
      setProcessingId(null);
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-orange-600">
            Monthly Budget
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight">
            Budget Overview
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Confirmed dan needs review dihitung; ignored tidak dihitung.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="flex items-center gap-2 rounded-xl border border-orange-200 px-3 py-2 text-xs font-bold text-orange-700 hover:bg-orange-50"
            onClick={() => openPlanForm()}
            type="button"
          >
            <CalendarPlus size={15} />
            Add planned expense
          </button>
          <button
            className="flex items-center gap-2 rounded-xl bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700"
            onClick={() => openBudgetForm()}
            type="button"
          >
            <Plus size={15} />
            Add budget
          </button>
        </div>
      </div>

      {loadError ? (
        <p className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {loadError}
        </p>
      ) : null}

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
          <LoaderCircle className="animate-spin" size={18} />
          Memuat budget planner...
        </div>
      ) : (
        <>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              ["Total budget", formatCurrency(overview.total_budget)],
              ["Spent", formatCurrency(overview.total_spent)],
              ["Remaining", formatCurrency(overview.remaining_budget)],
              ["Usage", `${Math.round(overview.usage_percent)}%`],
            ].map(([label, value]) => (
              <div className="rounded-2xl bg-slate-50 p-4" key={label}>
                <p className="text-xs font-semibold text-slate-500">{label}</p>
                <p className="mt-2 text-lg font-bold text-slate-950">{value}</p>
              </div>
            ))}
          </div>

          <div className="mt-5">
            {budgets.length > 0 ? (
              <BudgetProgressList
                budgets={budgets}
                onDelete={deleteBudget}
                onEdit={openBudgetForm}
                onToggle={(budget) =>
                  void updateBudget(budget, { is_active: !budget.is_active })
                }
                overview={overview}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center">
                <CircleDollarSign
                  className="mx-auto text-slate-400"
                  size={28}
                />
                <p className="mt-3 font-bold text-slate-800">
                  Belum ada budget untuk bulan ini.
                </p>
                <button
                  className="mt-3 text-sm font-bold text-orange-700 hover:text-orange-800"
                  onClick={() => openBudgetForm()}
                  type="button"
                >
                  Create monthly budget
                </button>
              </div>
            )}
          </div>

          <div className="mt-6 grid gap-5 xl:grid-cols-[1.4fr_0.6fr]">
            <div>
              <div className="mb-3 flex items-center justify-between gap-3">
                <h3 className="font-bold">Upcoming Planned Expenses</h3>
                <button
                  className="text-xs font-bold text-orange-700"
                  onClick={() => openPlanForm()}
                  type="button"
                >
                  Add planned expense
                </button>
              </div>
              <PlannedExpenses
                items={plannedExpenses}
                onCancel={(plan) =>
                  void updatePlanStatus(plan, "cancelled")
                }
                onComplete={(plan) =>
                  void updatePlanStatus(plan, "completed")
                }
                onConvert={(plan) => void convertPlan(plan)}
                onDelete={(plan) => void deletePlan(plan)}
                onEdit={openPlanForm}
                processingId={processingId}
              />
            </div>
            <BudgetAlertPreview insights={overview.insights} />
          </div>
        </>
      )}

      {isBudgetFormOpen ? (
        <BudgetPlanForm
          budget={editingBudget}
          categories={categories}
          error={formError}
          isSaving={isSaving}
          month={month}
          onClose={() => {
            setIsBudgetFormOpen(false);
            setEditingBudget(null);
          }}
          onSubmit={saveBudget}
          year={year}
        />
      ) : null}

      {isPlanFormOpen ? (
        <PlannedExpenseForm
          categories={categories}
          error={formError}
          isSaving={isSaving}
          onClose={() => {
            setIsPlanFormOpen(false);
            setEditingPlan(null);
          }}
          onSubmit={savePlannedExpense}
          plannedExpense={editingPlan}
          selectedMonth={selectedMonth}
        />
      ) : null}
    </section>
  );
}
