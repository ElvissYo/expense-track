import { addDays, format, parseISO } from "date-fns";
import type { PlannedExpense } from "@/lib/budget/types";

export function getJakartaDateKey(referenceDate = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    day: "2-digit",
    month: "2-digit",
    timeZone: "Asia/Jakarta",
    year: "numeric",
  }).formatToParts(referenceDate);
  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );

  return `${values.year}-${values.month}-${values.day}`;
}

export function getPlannedExpenseDueType({
  plannedExpense,
  referenceDate = new Date(),
}: {
  plannedExpense: Pick<PlannedExpense, "planned_date" | "status">;
  referenceDate?: Date;
}) {
  if (plannedExpense.status !== "planned") {
    return null;
  }

  const today = getJakartaDateKey(referenceDate);
  const tomorrow = format(addDays(parseISO(today), 1), "yyyy-MM-dd");

  if (plannedExpense.planned_date === today) {
    return "planned_due_today" as const;
  }

  if (plannedExpense.planned_date === tomorrow) {
    return "planned_due_tomorrow" as const;
  }

  return null;
}

export function buildActualExpenseFromPlan(
  plannedExpense: Pick<
    PlannedExpense,
    "category_id" | "planned_amount" | "planned_date" | "title"
  >,
) {
  return {
    amount: plannedExpense.planned_amount,
    category_id: plannedExpense.category_id,
    currency: "IDR",
    description: plannedExpense.title,
    original_input_type: "manual_form",
    source: "manual",
    status: "confirmed",
    transaction_date: plannedExpense.planned_date,
  } as const;
}
