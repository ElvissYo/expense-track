"use client";

import {
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  CircleDollarSign,
  LogOut,
  Plus,
  ReceiptText,
  WalletCards,
} from "lucide-react";
import { format, isSameMonth, isToday, parseISO, subMonths } from "date-fns";
import { id } from "date-fns/locale";
import { useMemo, useState } from "react";
import { logout } from "@/app/dashboard/actions";
import { BudgetOverview } from "@/components/dashboard/budget-overview";
import { ExpenseForm, type ExpensePayload } from "@/components/dashboard/expense-form";
import { ExpenseDetailModal } from "@/components/dashboard/expense-detail-modal";
import { ExpenseList } from "@/components/dashboard/expense-list";
import { ImportActivity } from "@/components/dashboard/import-activity";
import {
  SpendingChart,
  type ChartItem,
} from "@/components/dashboard/spending-chart";
import { formatCurrency, formatMonth } from "@/lib/formatters";
import type { Category, Expense } from "@/types/expense";
import type { ImportLog } from "@/types/import-log";

type ExpenseDashboardProps = {
  categories: Category[];
  initialExpenses: Expense[];
  initialImportLogs: ImportLog[];
  userEmail: string | null;
};

type ExpenseResponse = {
  expense?: Expense;
  error?: string;
};

async function parseResponse(response: Response) {
  const payload = (await response.json().catch(() => ({}))) as ExpenseResponse;

  if (!response.ok) {
    throw new Error(payload.error ?? "Request could not be processed.");
  }

  return payload;
}

function StatCard({
  label,
  value,
  detail,
  icon,
}: {
  label: string;
  value: string;
  detail: string;
  icon: React.ReactNode;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        <div className="rounded-xl bg-orange-50 p-2 text-orange-600">{icon}</div>
      </div>
      <p className="mt-5 text-2xl font-bold tracking-tight text-slate-950">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </article>
  );
}

export function ExpenseDashboard({
  categories,
  initialExpenses,
  initialImportLogs,
  userEmail,
}: ExpenseDashboardProps) {
  const [expenses, setExpenses] = useState(initialExpenses);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [viewingExpense, setViewingExpense] = useState<Expense | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showTransactions, setShowTransactions] = useState(false);
  const now = useMemo(() => new Date(), []);
  const [selectedMonth, setSelectedMonth] = useState(
    () => new Date(now.getFullYear(), now.getMonth(), 1),
  );

  const confirmedExpenses = useMemo(
    () => expenses.filter((expense) => expense.status === "confirmed"),
    [expenses],
  );
  const reviewCount = expenses.filter(
    (expense) =>
      expense.status === "needs_review" ||
      expense.status === "ocr_failed" ||
      expense.status === "parser_failed",
  ).length;
  const monthlyExpenses = useMemo(
    () =>
      confirmedExpenses.filter((expense) =>
        expense.amount !== null &&
        isSameMonth(parseISO(expense.transaction_date), selectedMonth),
      ),
    [confirmedExpenses, selectedMonth],
  );

  const monthlyTotal = monthlyExpenses.reduce(
    (total, expense) => total + (expense.amount ?? 0),
    0,
  );
  const todayTotal = confirmedExpenses
    .filter((expense) => isToday(parseISO(expense.transaction_date)))
    .reduce((total, expense) => total + (expense.amount ?? 0), 0);
  const largestExpense = monthlyExpenses.reduce(
    (largest, expense) => Math.max(largest, expense.amount ?? 0),
    0,
  );

  // Spending per month for the six months ending at the selected month. Months
  // with no confirmed expenses stay at zero so the trend renders an empty bar.
  const monthlyChartData = useMemo(
    () =>
      Array.from({ length: 6 }, (_, index) => {
        const monthDate = subMonths(selectedMonth, 5 - index);
        const amount = confirmedExpenses
          .filter(
            (expense) =>
              expense.amount !== null &&
              isSameMonth(parseISO(expense.transaction_date), monthDate),
          )
          .reduce((total, expense) => total + (expense.amount ?? 0), 0);

        return {
          name: format(monthDate, "MMM yy", { locale: id }),
          amount,
          color: "#f97316",
        } satisfies ChartItem;
      }),
    [confirmedExpenses, selectedMonth],
  );

  function openCreateForm() {
    setEditingExpense(null);
    setFormError(null);
    setIsFormOpen(true);
  }

  function openEditForm(expense: Expense) {
    setEditingExpense(expense);
    setViewingExpense(null);
    setFormError(null);
    setIsFormOpen(true);
  }

  function openView(expense: Expense) {
    setViewingExpense(expense);
  }

  function closeView() {
    setViewingExpense(null);
  }

  function closeForm() {
    if (isSaving) {
      return;
    }

    setIsFormOpen(false);
    setEditingExpense(null);
    setFormError(null);
  }

  async function saveExpense(payload: ExpensePayload) {
    setIsSaving(true);
    setFormError(null);

    try {
      const response = await fetch("/api/expenses", {
        method: editingExpense ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          editingExpense ? { id: editingExpense.id, ...payload } : payload,
        ),
      });
      const data = await parseResponse(response);

      if (!data.expense) {
        throw new Error("Incomplete expense response.");
      }

      setExpenses((current) =>
        editingExpense
          ? current.map((expense) =>
              expense.id === data.expense?.id ? data.expense : expense,
            )
          : [data.expense!, ...current],
      );
      setIsFormOpen(false);
      setEditingExpense(null);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Failed to save expense.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function deleteExpense(expense: Expense) {
    if (!window.confirm("Delete this expense?")) {
      return;
    }

    setDeletingId(expense.id);

    try {
      const response = await fetch("/api/expenses", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: expense.id }),
      });

      await parseResponse(response);
      setExpenses((current) =>
        current.filter((item) => item.id !== expense.id),
      );
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Failed to delete expense.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function reviewExpense(
    expense: Expense,
    action: "confirm" | "ignore",
  ) {
    setReviewingId(expense.id);

    try {
      const response = await fetch(`/api/expenses/${expense.id}/review`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await parseResponse(response);

      if (!data.expense) {
        throw new Error("Incomplete expense response.");
      }

      setExpenses((current) =>
        current.map((item) =>
          item.id === data.expense?.id ? data.expense : item,
        ),
      );
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : "Failed to save review.",
      );
    } finally {
      setReviewingId(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-950">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-orange-100 p-2.5 text-orange-600">
              <WalletCards size={22} />
            </div>
            <div>
              <p className="text-sm font-bold tracking-tight">Expense Tracker</p>
              <p className="hidden text-xs text-slate-500 sm:block">
                {userEmail ?? "Personal dashboard"}
              </p>
            </div>
          </div>

          <form action={logout}>
            <button
              className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 transition hover:bg-slate-50 hover:text-slate-950"
              type="submit"
            >
              <LogOut size={15} />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.18em] text-orange-600">
              Personal finance
            </p>
            <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
              Expense summary
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              Track transactions and log daily spending.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="text-xs font-bold text-slate-600">
              Active month
              <input
                className="mt-1 block rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                onChange={(event) => {
                  const [year, month] = event.target.value.split("-").map(Number);
                  setSelectedMonth(new Date(year, month - 1, 1));
                }}
                type="month"
                value={`${selectedMonth.getFullYear()}-${String(selectedMonth.getMonth() + 1).padStart(2, "0")}`}
              />
            </label>
            <button
              className="flex items-center justify-center gap-2 self-end rounded-xl bg-orange-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-orange-600/20 transition hover:bg-orange-700"
              onClick={openCreateForm}
              type="button"
            >
              <Plus size={18} />
              Add expense
            </button>
          </div>
        </div>

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            detail={formatMonth(selectedMonth)}
            icon={<CircleDollarSign size={18} />}
            label="Total this month"
            value={formatCurrency(monthlyTotal)}
          />
          <StatCard
            detail="Spending today"
            icon={<CalendarDays size={18} />}
            label="Today"
            value={formatCurrency(todayTotal)}
          />
          <StatCard
            detail="Transactions recorded this month"
            icon={<ReceiptText size={18} />}
            label="Transactions"
            value={String(monthlyExpenses.length)}
          />
          <StatCard
            detail="Largest transaction this month"
            icon={<ArrowUpRight size={18} />}
            label="Largest expense"
            value={formatCurrency(largestExpense)}
          />
        </section>

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="mb-3">
            <p className="text-sm font-bold text-slate-950">
              Monthly spending
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total spending for the last six months up to{" "}
              {formatMonth(selectedMonth)}
            </p>
          </div>
          <SpendingChart data={monthlyChartData} />
        </section>

        <BudgetOverview
          categories={categories}
          expenses={expenses}
          onExpenseCreated={(expense) =>
            setExpenses((current) => [expense, ...current])
          }
          selectedMonth={selectedMonth}
        />

        {reviewCount > 0 ? (
          <section className="mt-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-bold">
                {reviewCount} transactions need review.
              </p>
              <p className="mt-1 text-xs text-amber-700">
                Confirm or ignore parser results before they enter analytics.
              </p>
            </div>
            <span className="w-fit rounded-full bg-white px-3 py-1 text-xs font-bold text-amber-700 shadow-sm">
              Review queue
            </span>
          </section>
        ) : null}

        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <button
            aria-expanded={showTransactions}
            className="flex w-full items-center justify-between gap-4 text-left"
            onClick={() => setShowTransactions((open) => !open)}
            type="button"
          >
            <div>
              <h2 className="text-lg font-bold tracking-tight">
                Recent transactions
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Showing up to the latest 200 transactions.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">
                {expenses.length} transactions
              </span>
              <ChevronDown
                className={`text-slate-400 transition-transform ${showTransactions ? "rotate-180" : ""}`}
                size={20}
              />
            </div>
          </button>

          {showTransactions ? (
            <div className="mt-5">
              <ExpenseList
                deletingId={deletingId}
                expenses={expenses}
                onDelete={deleteExpense}
                onEdit={openEditForm}
                onReview={reviewExpense}
                onView={openView}
                reviewingId={reviewingId}
              />
            </div>
          ) : null}
        </section>

        <ImportActivity logs={initialImportLogs} />
      </div>

      {isFormOpen ? (
        <ExpenseForm
          categories={categories}
          error={formError}
          expense={editingExpense}
          isSaving={isSaving}
          onClose={closeForm}
          onSubmit={saveExpense}
        />
      ) : null}

      {viewingExpense ? (
        <ExpenseDetailModal
          expense={viewingExpense}
          onClose={closeView}
          onEdit={openEditForm}
        />
      ) : null}
    </main>
  );
}
