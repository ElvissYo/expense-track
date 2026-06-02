"use client";

import { Check, Pencil, Trash2, X } from "lucide-react";
import { formatCurrency, formatTransactionDate } from "@/lib/formatters";
import type { Expense } from "@/types/expense";

type ExpenseListProps = {
  expenses: Expense[];
  deletingId: string | null;
  reviewingId: string | null;
  onDelete: (expense: Expense) => Promise<void>;
  onEdit: (expense: Expense) => void;
  onReview: (expense: Expense, action: "confirm" | "ignore") => Promise<void>;
};

const statusLabels: Record<Expense["status"], string> = {
  confirmed: "Confirmed",
  needs_review: "Perlu review",
  ignored: "Diabaikan",
  ocr_failed: "OCR gagal",
  parser_failed: "Parser gagal",
};

const sourceLabels: Record<Expense["source"], string> = {
  manual: "Manual",
  telegram_command: "Telegram",
  telegram_nlp: "Telegram NLP",
  telegram_ai: "Telegram AI",
  whatsapp_ai: "WhatsApp AI",
  telegram_receipt_ocr: "Receipt OCR",
  gmail: "Gmail",
};

function statusClassName(status: Expense["status"]) {
  if (status === "confirmed") {
    return "bg-emerald-50 text-emerald-700";
  }

  if (status === "needs_review") {
    return "bg-amber-50 text-amber-700";
  }

  return "bg-slate-100 text-slate-600";
}

export function ExpenseList({
  expenses,
  deletingId,
  reviewingId,
  onDelete,
  onEdit,
  onReview,
}: ExpenseListProps) {
  if (expenses.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 py-14 text-center">
        <p className="font-semibold text-slate-700">Belum ada pengeluaran.</p>
        <p className="mt-1 text-sm text-slate-500">
          Gunakan tombol tambah untuk mencatat transaksi pertama.
        </p>
      </div>
    );
  }

  return (
    <div className="divide-y divide-slate-100">
      {expenses.map((expense) => {
        const canModify = expense.source === "manual";
        const canConfirm = expense.status === "needs_review";
        const canIgnore = [
          "needs_review",
          "ocr_failed",
          "parser_failed",
        ].includes(expense.status);

        return (
          <article
            className="flex flex-col gap-4 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            key={expense.id}
          >
            <div
              className="h-10 w-1 shrink-0 rounded-full sm:h-12"
              style={{ backgroundColor: expense.category?.color ?? "#94a3b8" }}
            />

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="truncate font-bold text-slate-900">
                  {expense.merchant || expense.description || "Pengeluaran"}
                </h3>
                <span
                  className={`rounded-full px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${statusClassName(expense.status)}`}
                >
                  {statusLabels[expense.status]}
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {formatTransactionDate(expense.transaction_date)}
                {" · "}
                {expense.category?.name ?? "Tanpa kategori"}
                {" · "}
                {sourceLabels[expense.source]}
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 sm:justify-end">
              <p className="font-bold tabular-nums text-slate-950">
                {expense.amount === null
                  ? "Nominal belum terbaca"
                  : formatCurrency(expense.amount, expense.currency)}
              </p>

              {canIgnore ? (
                <div className="flex items-center gap-1">
                  {canConfirm ? (
                    <button
                      aria-label="Konfirmasi expense"
                      className="rounded-lg p-2 text-emerald-600 transition hover:bg-emerald-50 disabled:opacity-50"
                      disabled={reviewingId === expense.id}
                      onClick={() => onReview(expense, "confirm")}
                      type="button"
                    >
                      <Check size={17} />
                    </button>
                  ) : null}
                  <button
                    aria-label="Abaikan expense"
                    className="rounded-lg p-2 text-red-500 transition hover:bg-red-50 disabled:opacity-50"
                    disabled={reviewingId === expense.id}
                    onClick={() => onReview(expense, "ignore")}
                    type="button"
                  >
                    <X size={17} />
                  </button>
                </div>
              ) : null}

              {canModify ? (
                <div className="flex items-center gap-1">
                  <button
                    aria-label="Edit expense"
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    onClick={() => onEdit(expense)}
                    type="button"
                  >
                    <Pencil size={16} />
                  </button>
                  <button
                    aria-label="Hapus expense"
                    className="rounded-lg p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                    disabled={deletingId === expense.id}
                    onClick={() => onDelete(expense)}
                    type="button"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}
