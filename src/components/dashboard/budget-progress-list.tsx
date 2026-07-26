"use client";

import { Pencil, Power, Trash2 } from "lucide-react";
import type {
  BudgetOverviewData,
  BudgetPlan,
  BudgetProgress,
  BudgetStatus,
} from "@/lib/budget/types";
import { formatCurrency } from "@/lib/formatters";

const statusStyle: Record<BudgetStatus, string> = {
  safe: "bg-emerald-100 text-emerald-700",
  warning: "bg-amber-100 text-amber-800",
  over_budget: "bg-red-100 text-red-700",
};

const progressStyle: Record<BudgetStatus, string> = {
  safe: "bg-emerald-500",
  warning: "bg-amber-500",
  over_budget: "bg-red-500",
};

const statusLabel: Record<BudgetStatus, string> = {
  safe: "Safe",
  warning: "Warning",
  over_budget: "Over Budget",
};

type BudgetProgressListProps = {
  budgets: BudgetPlan[];
  overview: BudgetOverviewData;
  onDelete: (budget: BudgetPlan) => void;
  onEdit: (budget: BudgetPlan) => void;
  onToggle: (budget: BudgetPlan) => void;
};

function ProgressCard({
  budget,
  onDelete,
  onEdit,
  onToggle,
}: {
  budget: BudgetPlan;
  onDelete: (budget: BudgetPlan) => void;
  onEdit: (budget: BudgetPlan) => void;
  onToggle: (budget: BudgetPlan) => void;
}) {
  const progress = budget as BudgetProgress;
  const hasProgress = "usage_percent" in budget;
  const status = hasProgress ? progress.status : "safe";
  const usage = hasProgress ? progress.usage_percent : 0;

  return (
    <article className="rounded-2xl border border-slate-200 p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="font-bold text-slate-950">{budget.name}</h4>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${budget.is_active ? statusStyle[status] : "bg-slate-100 text-slate-500"}`}
            >
              {budget.is_active ? statusLabel[status] : "Disabled"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {budget.category?.name ?? "Global monthly budget"}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            aria-label={budget.is_active ? "Deactivate" : "Activate"}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            onClick={() => onToggle(budget)}
            type="button"
          >
            <Power size={15} />
          </button>
          <button
            aria-label="Edit budget"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            onClick={() => onEdit(budget)}
            type="button"
          >
            <Pencil size={15} />
          </button>
          <button
            aria-label="Delete budget"
            className="rounded-lg p-2 text-slate-500 hover:bg-red-50 hover:text-red-600"
            onClick={() => onDelete(budget)}
            type="button"
          >
            <Trash2 size={15} />
          </button>
        </div>
      </div>

      {hasProgress ? (
        <>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${progressStyle[status]}`}
              style={{ width: `${Math.min(100, usage)}%` }}
            />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <p>
              <span className="block text-slate-500">Budget</span>
              <strong>{formatCurrency(progress.amount)}</strong>
            </p>
            <p>
              <span className="block text-slate-500">Spent</span>
              <strong>{formatCurrency(progress.spent_amount)}</strong>
            </p>
            <p>
              <span className="block text-slate-500">Remaining</span>
              <strong>{formatCurrency(progress.remaining_amount)}</strong>
            </p>
            <p>
              <span className="block text-slate-500">Usage</span>
              <strong>{Math.round(progress.usage_percent)}%</strong>
            </p>
          </div>
        </>
      ) : null}
    </article>
  );
}

export function BudgetProgressList({
  budgets,
  overview,
  onDelete,
  onEdit,
  onToggle,
}: BudgetProgressListProps) {
  const progressById = new Map(
    [overview.global, ...overview.categories]
      .filter((item): item is BudgetProgress => item !== null)
      .map((item) => [item.id, item]),
  );

  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {budgets.map((budget) => (
        <ProgressCard
          budget={progressById.get(budget.id) ?? budget}
          key={budget.id}
          onDelete={onDelete}
          onEdit={onEdit}
          onToggle={onToggle}
        />
      ))}
    </div>
  );
}
