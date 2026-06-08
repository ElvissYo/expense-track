"use client";

import { X } from "lucide-react";
import { format } from "date-fns";
import { useState, type FormEvent } from "react";
import type { Category, Expense } from "@/types/expense";

export type ExpensePayload = {
  amount: number;
  currency: string;
  merchant: string;
  category_id: string;
  description: string;
  transaction_date: string;
  status: "confirmed" | "needs_review" | "ignored";
  review_notes: string;
};

type ExpenseFormState = {
  amount: string;
  currency: string;
  merchant: string;
  category_id: string;
  description: string;
  transaction_date: string;
  status: ExpensePayload["status"];
  review_notes: string;
};

type ExpenseFormProps = {
  categories: Category[];
  expense: Expense | null;
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: ExpensePayload) => Promise<void>;
};

function createInitialState(expense: Expense | null): ExpenseFormState {
  return {
    amount:
      expense?.amount === null || expense?.amount === undefined
        ? ""
        : String(expense.amount),
    currency: expense?.currency ?? "IDR",
    merchant: expense?.merchant ?? "",
    category_id: expense?.category_id ?? "",
    description: expense?.description ?? "",
    transaction_date: expense?.transaction_date ?? format(new Date(), "yyyy-MM-dd"),
    status:
      expense?.status === "confirmed" ||
      expense?.status === "ignored" ||
      expense?.status === "needs_review"
        ? expense.status
        : "needs_review",
    review_notes: expense?.review_notes ?? "",
  };
}

function isEditableStatus(value: string): value is ExpensePayload["status"] {
  return value === "confirmed" || value === "needs_review" || value === "ignored";
}

export function ExpenseForm({
  categories,
  expense,
  error,
  isSaving,
  onClose,
  onSubmit,
}: ExpenseFormProps) {
  const [form, setForm] = useState(() => createInitialState(expense));

  function updateField<Key extends keyof ExpenseFormState>(
    field: Key,
    value: ExpenseFormState[Key],
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await onSubmit({
      ...form,
      amount: Number(form.amount),
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <section
        aria-modal="true"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-2xl sm:rounded-3xl sm:p-7"
        role="dialog"
      >
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">
              Expense review
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-950">
              {expense ? "Edit pengeluaran" : "Tambah pengeluaran"}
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

        {error ? (
          <p className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        ) : null}

        <form className="space-y-5" onSubmit={handleSubmit}>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Nominal
              <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-orange-500 focus-within:ring-4 focus-within:ring-orange-100">
                <span className="border-r border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">
                  Rp
                </span>
                <input
                  className="min-w-0 flex-1 px-3 py-3 font-normal outline-none"
                  inputMode="numeric"
                  min="1"
                  name="amount"
                  onChange={(event) => updateField("amount", event.target.value)}
                  placeholder="25000"
                  required
                  type="number"
                  value={form.amount}
                />
              </div>
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Tanggal transaksi
              <input
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                name="transaction_date"
                onChange={(event) =>
                  updateField("transaction_date", event.target.value)
                }
                required
                type="date"
                value={form.transaction_date}
              />
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Merchant
              <input
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                maxLength={120}
                name="merchant"
                onChange={(event) => updateField("merchant", event.target.value)}
                placeholder="Contoh: Warung Padang"
                value={form.merchant}
              />
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Kategori
              <select
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                name="category_id"
                onChange={(event) =>
                  updateField("category_id", event.target.value)
                }
                required
                value={form.category_id}
              >
                <option value="">Pilih kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-sm font-semibold text-slate-700">
            Deskripsi
            <textarea
              className="mt-2 min-h-24 w-full resize-y rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              maxLength={500}
              name="description"
              onChange={(event) => updateField("description", event.target.value)}
              placeholder="Opsional"
              value={form.description}
            />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Status
              <select
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                name="status"
                onChange={(event) => {
                  if (isEditableStatus(event.target.value)) {
                    updateField("status", event.target.value);
                  }
                }}
                required
                value={form.status}
              >
                <option value="confirmed">Confirmed</option>
                <option value="needs_review">Needs Review</option>
                <option value="ignored">Ignored</option>
              </select>
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Review notes
              <textarea
                className="mt-2 min-h-24 w-full resize-y rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none transition focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                maxLength={500}
                name="review_notes"
                onChange={(event) =>
                  updateField("review_notes", event.target.value)
                }
                placeholder="Opsional"
                value={form.review_notes}
              />
            </label>
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50"
              onClick={onClose}
              type="button"
            >
              Batal
            </button>
            <button
              className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Menyimpan..." : "Simpan pengeluaran"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
