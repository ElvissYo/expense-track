"use client";

import { X } from "lucide-react";
import { format } from "date-fns";
import { useState, type FormEvent } from "react";
import type {
  PlannedExpense,
  PlannedExpenseStatus,
} from "@/lib/budget/types";
import type { Category } from "@/types/expense";

export type PlannedExpensePayload = {
  category_id: string | null;
  notes: string | null;
  planned_amount: number;
  planned_date: string;
  status: PlannedExpenseStatus;
  title: string;
};

type PlannedExpenseFormProps = {
  categories: Category[];
  error: string | null;
  isSaving: boolean;
  onClose: () => void;
  onSubmit: (payload: PlannedExpensePayload) => Promise<void>;
  plannedExpense: PlannedExpense | null;
  selectedMonth: Date;
};

export function PlannedExpenseForm({
  categories,
  error,
  isSaving,
  onClose,
  onSubmit,
  plannedExpense,
  selectedMonth,
}: PlannedExpenseFormProps) {
  const [title, setTitle] = useState(plannedExpense?.title ?? "");
  const [amount, setAmount] = useState(
    plannedExpense ? String(plannedExpense.planned_amount) : "",
  );
  const [categoryId, setCategoryId] = useState(
    plannedExpense?.category_id ?? "",
  );
  const [plannedDate, setPlannedDate] = useState(
    plannedExpense?.planned_date ??
      format(
        new Date(
          selectedMonth.getFullYear(),
          selectedMonth.getMonth(),
          Math.min(new Date().getDate(), 28),
        ),
        "yyyy-MM-dd",
      ),
  );
  const [status, setStatus] = useState<PlannedExpenseStatus>(
    plannedExpense?.status ?? "planned",
  );
  const [notes, setNotes] = useState(plannedExpense?.notes ?? "");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit({
      category_id: categoryId || null,
      notes: notes || null,
      planned_amount: Number(amount),
      planned_date: plannedDate,
      status,
      title,
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center sm:p-4">
      <section
        aria-modal="true"
        className="max-h-[92vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-2xl sm:max-w-xl sm:rounded-3xl sm:p-7"
        role="dialog"
      >
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-600">
              Future spending
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">
              {plannedExpense ? "Edit rencana" : "Tambah rencana"}
            </h2>
          </div>
          <button
            aria-label="Tutup"
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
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
          <label className="block text-sm font-semibold text-slate-700">
            Judul
            <input
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              maxLength={200}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Contoh: Bayar internet"
              required
              value={title}
            />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Nominal
              <input
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                min="1"
                onChange={(event) => setAmount(event.target.value)}
                required
                type="number"
                value={amount}
              />
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Tanggal rencana
              <input
                className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                onChange={(event) => setPlannedDate(event.target.value)}
                required
                type="date"
                value={plannedDate}
              />
            </label>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Kategori
              <select
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                onChange={(event) => setCategoryId(event.target.value)}
                value={categoryId}
              >
                <option value="">Tanpa kategori</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Status
              <select
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                onChange={(event) =>
                  setStatus(event.target.value as PlannedExpenseStatus)
                }
                value={status}
              >
                <option value="planned">Planned</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>
          </div>

          <label className="block text-sm font-semibold text-slate-700">
            Notes
            <textarea
              className="mt-2 min-h-24 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              maxLength={500}
              onChange={(event) => setNotes(event.target.value)}
              value={notes}
            />
          </label>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 hover:bg-slate-50"
              onClick={onClose}
              type="button"
            >
              Batal
            </button>
            <button
              className="rounded-xl bg-orange-600 px-5 py-3 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-60"
              disabled={isSaving}
              type="submit"
            >
              {isSaving ? "Menyimpan..." : "Simpan rencana"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
