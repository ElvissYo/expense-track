"use client";

import {
  CalendarCheck,
  Check,
  CircleDollarSign,
  Pencil,
  Trash2,
  XCircle,
} from "lucide-react";
import type { PlannedExpense } from "@/lib/budget/types";
import {
  formatCurrency,
  formatTransactionDate,
} from "@/lib/formatters";

type PlannedExpensesProps = {
  items: PlannedExpense[];
  onCancel: (item: PlannedExpense) => void;
  onComplete: (item: PlannedExpense) => void;
  onConvert: (item: PlannedExpense) => void;
  onDelete: (item: PlannedExpense) => void;
  onEdit: (item: PlannedExpense) => void;
  processingId: string | null;
};

const statusClass = {
  planned: "bg-blue-100 text-blue-700",
  completed: "bg-emerald-100 text-emerald-700",
  cancelled: "bg-slate-100 text-slate-600",
};

export function PlannedExpenses({
  items,
  onCancel,
  onComplete,
  onConvert,
  onDelete,
  onEdit,
  processingId,
}: PlannedExpensesProps) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 p-6 text-center">
        <CalendarCheck className="mx-auto text-slate-400" size={28} />
        <p className="mt-3 font-bold text-slate-800">
          Belum ada rencana pengeluaran.
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Tambahkan kebutuhan yang akan datang agar tidak terlewat.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item) => {
        const disabled = processingId === item.id;

        return (
          <article
            className="rounded-2xl border border-slate-200 p-4"
            key={item.id}
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="font-bold text-slate-950">{item.title}</h4>
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold capitalize ${statusClass[item.status]}`}
                  >
                    {item.status}
                  </span>
                </div>
                <p className="mt-2 text-sm font-bold text-orange-700">
                  {formatCurrency(item.planned_amount)}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatTransactionDate(item.planned_date)}
                  {item.category ? ` · ${item.category.name}` : ""}
                </p>
                {item.notes ? (
                  <p className="mt-2 text-xs text-slate-600">{item.notes}</p>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {item.status === "planned" ? (
                  <>
                    <button
                      className="flex items-center gap-1.5 rounded-lg bg-orange-600 px-3 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-60"
                      disabled={disabled}
                      onClick={() => onConvert(item)}
                      type="button"
                    >
                      <CircleDollarSign size={14} />
                      Jadikan transaksi
                    </button>
                    <button
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 disabled:opacity-60"
                      disabled={disabled}
                      onClick={() => onComplete(item)}
                      title="Tandai selesai tanpa membuat transaksi"
                      type="button"
                    >
                      <Check size={15} />
                    </button>
                    <button
                      className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                      disabled={disabled}
                      onClick={() => onCancel(item)}
                      title="Batalkan"
                      type="button"
                    >
                      <XCircle size={15} />
                    </button>
                  </>
                ) : null}
                <button
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                  disabled={disabled}
                  onClick={() => onEdit(item)}
                  title="Edit"
                  type="button"
                >
                  <Pencil size={15} />
                </button>
                <button
                  className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-red-50 hover:text-red-600 disabled:opacity-60"
                  disabled={disabled}
                  onClick={() => onDelete(item)}
                  title="Hapus"
                  type="button"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}
