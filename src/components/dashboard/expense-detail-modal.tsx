"use client";

import { Pencil, X } from "lucide-react";
import { formatCurrency, formatTransactionDate } from "@/lib/formatters";
import type { Expense } from "@/types/expense";

type ExpenseDetailModalProps = {
  expense: Expense;
  onClose: () => void;
  onEdit: (expense: Expense) => void;
};

const statusLabels: Record<Expense["status"], string> = {
  confirmed: "Confirmed",
  needs_review: "Needs Review",
  ignored: "Ignored",
  ocr_failed: "OCR Failed",
  parser_failed: "Parser Failed",
};

const sourceLabels: Record<Expense["source"], string> = {
  manual: "Manual",
  telegram_command: "Telegram Command",
  telegram_nlp: "Telegram NLP",
  telegram_ai: "Telegram AI",
  whatsapp_ai: "WhatsApp AI",
  telegram_receipt_ocr: "Receipt OCR",
  gmail: "Gmail",
};

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
      <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <div className="mt-1 break-words text-sm font-semibold text-slate-900">
        {value || "-"}
      </div>
    </div>
  );
}

export function ExpenseDetailModal({
  expense,
  onClose,
  onEdit,
}: ExpenseDetailModalProps) {
  const parsedItems =
    expense.parsed_items && expense.parsed_items.length > 0
      ? JSON.stringify(expense.parsed_items, null, 2)
      : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <section
        aria-modal="true"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-3xl sm:rounded-3xl sm:p-7"
        role="dialog"
      >
        <div className="mb-6 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">
              Expense detail
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
              {expense.merchant || expense.description || "Pengeluaran"}
            </h2>
          </div>
          <button
            aria-label="Tutup"
            className="rounded-full p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
            onClick={onClose}
            type="button"
          >
            <X size={22} />
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <DetailRow
            label="Amount"
            value={
              expense.amount === null
                ? "Nominal belum terbaca"
                : formatCurrency(expense.amount, expense.currency)
            }
          />
          <DetailRow label="Status" value={statusLabels[expense.status]} />
          <DetailRow label="Merchant" value={expense.merchant} />
          <DetailRow label="Category" value={expense.category?.name} />
          <DetailRow label="Description" value={expense.description} />
          <DetailRow
            label="Transaction date"
            value={formatTransactionDate(expense.transaction_date)}
          />
          <DetailRow label="Source" value={sourceLabels[expense.source]} />
          <DetailRow
            label="Parser confidence"
            value={
              expense.parser_confidence === null
                ? null
                : `${Math.round(expense.parser_confidence * 100)}%`
            }
          />
          <DetailRow label="External ID" value={expense.external_id} />
          <DetailRow label="Updated at" value={expense.updated_at} />
        </div>

        {expense.raw_text ? (
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              Raw text
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-slate-900">
              {expense.raw_text}
            </p>
          </div>
        ) : null}

        {expense.review_notes ? (
          <div className="mt-4 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-amber-700">
              Review notes
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-amber-950">
              {expense.review_notes}
            </p>
          </div>
        ) : null}

        {parsedItems ? (
          <div className="mt-4 rounded-xl border border-slate-100 bg-slate-950 px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-300">
              Parsed items
            </p>
            <pre className="mt-2 max-h-64 overflow-auto text-xs text-slate-100">
              {parsedItems}
            </pre>
          </div>
        ) : null}

        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
            onClick={onClose}
            type="button"
          >
            Tutup
          </button>
          <button
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-700"
            onClick={() => onEdit(expense)}
            type="button"
          >
            <Pencil size={16} />
            Edit
          </button>
        </div>
      </section>
    </div>
  );
}
