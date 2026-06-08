"use client";

import { X } from "lucide-react";
import { useState, type FormEvent } from "react";
import type { BudgetPlan } from "@/lib/budget/types";
import type { Category } from "@/types/expense";

export type BudgetPlanPayload = {
  alert_threshold_percent: number;
  amount: number;
  category_id: string | null;
  is_active: boolean;
  month: number;
  name: string;
  period_type: "monthly";
  year: number;
};

type BudgetPlanFormProps = {
  budget: BudgetPlan | null;
  categories: Category[];
  error: string | null;
  isSaving: boolean;
  month: number;
  onClose: () => void;
  onSubmit: (payload: BudgetPlanPayload) => Promise<void>;
  year: number;
};

export function BudgetPlanForm({
  budget,
  categories,
  error,
  isSaving,
  month,
  onClose,
  onSubmit,
  year,
}: BudgetPlanFormProps) {
  const [name, setName] = useState(budget?.name ?? "");
  const [amount, setAmount] = useState(
    budget ? String(budget.amount) : "",
  );
  const [categoryId, setCategoryId] = useState(
    budget?.category_id ?? "",
  );
  const [threshold, setThreshold] = useState(
    String(budget?.alert_threshold_percent ?? 80),
  );
  const [isActive, setIsActive] = useState(budget?.is_active ?? true);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit({
      alert_threshold_percent: Number(threshold),
      amount: Number(amount),
      category_id: categoryId || null,
      is_active: isActive,
      month,
      name,
      period_type: "monthly",
      year,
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
              Monthly budget
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight">
              {budget ? "Edit budget" : "Buat budget"}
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
            Nama budget
            <input
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Budget makan"
              required
              value={name}
            />
          </label>

          <div className="grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Nominal
              <div className="mt-2 flex overflow-hidden rounded-xl border border-slate-200 focus-within:border-orange-500 focus-within:ring-4 focus-within:ring-orange-100">
                <span className="border-r border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">
                  Rp
                </span>
                <input
                  className="min-w-0 flex-1 px-3 py-3 font-normal outline-none"
                  min="1"
                  onChange={(event) => setAmount(event.target.value)}
                  required
                  type="number"
                  value={amount}
                />
              </div>
            </label>

            <label className="text-sm font-semibold text-slate-700">
              Kategori
              <select
                className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
                onChange={(event) => setCategoryId(event.target.value)}
                value={categoryId}
              >
                <option value="">Global bulanan</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block text-sm font-semibold text-slate-700">
            Threshold peringatan (%)
            <input
              className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 font-normal outline-none focus:border-orange-500 focus:ring-4 focus:ring-orange-100"
              max="100"
              min="1"
              onChange={(event) => setThreshold(event.target.value)}
              required
              type="number"
              value={threshold}
            />
          </label>

          <label className="flex items-center gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm font-semibold text-slate-700">
            <input
              checked={isActive}
              onChange={(event) => setIsActive(event.target.checked)}
              type="checkbox"
            />
            Aktifkan budget dan alert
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
              {isSaving ? "Menyimpan..." : "Simpan budget"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
