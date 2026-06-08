import "server-only";
import { addDays, format, parseISO } from "date-fns";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  buildBudgetAlertMessage,
  buildPlannedExpenseAlertMessage,
  getBudgetAlertType,
  getPlannedAlertType,
} from "@/lib/budget/budget-alerts";
import { calculateBudgetOverview } from "@/lib/budget/budget-calculations";
import {
  budgetPlanSelect,
  normalizeBudgetPlan,
  normalizePlannedExpense,
  plannedExpenseSelect,
} from "@/lib/budget/normalizers";
import { getJakartaDateKey } from "@/lib/budget/planned-expenses";
import type {
  BudgetAlertType,
  BudgetPlan,
  PlannedExpense,
} from "@/lib/budget/types";
import { sendTelegramMessage } from "@/lib/telegram/send-message";

type AlertSummary = {
  budgets_checked: number;
  planned_expenses_checked: number;
  sent: number;
  skipped_duplicate: number;
  skipped_without_telegram: number;
  failed: number;
};

type AlertReservation = {
  alertType: BudgetAlertType;
  budgetId?: string;
  chatId: string;
  message: string;
  month: number;
  plannedExpenseId?: string;
  userId: string;
  year: number;
};

type TelegramUserRow = {
  user_id: string;
  telegram_chat_id: number | string | null;
};

type ExpenseRow = {
  user_id: string;
  amount: number | null;
  category_id: string | null;
  status: string;
  transaction_date: string;
};

function groupByUser<T extends { user_id: string }>(rows: T[]) {
  const grouped = new Map<string, T[]>();

  for (const row of rows) {
    const current = grouped.get(row.user_id) ?? [];
    current.push(row);
    grouped.set(row.user_id, current);
  }

  return grouped;
}

async function reserveAndSendAlert({
  admin,
  alert,
}: {
  admin: SupabaseClient;
  alert: AlertReservation;
}) {
  const { data, error } = await admin
    .from("budget_alert_logs")
    .insert({
      alert_type: alert.alertType,
      budget_id: alert.budgetId ?? null,
      message: alert.message,
      month: alert.month,
      planned_expense_id: alert.plannedExpenseId ?? null,
      sent_to_telegram_chat_id: alert.chatId,
      user_id: alert.userId,
      year: alert.year,
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    return "duplicate" as const;
  }

  if (error) {
    throw error;
  }

  try {
    await sendTelegramMessage({
      chatId: alert.chatId,
      text: alert.message,
    });
    return "sent" as const;
  } catch (error) {
    await admin.from("budget_alert_logs").delete().eq("id", data.id);
    throw error;
  }
}

export async function runBudgetAlerts({
  admin,
  referenceDate = new Date(),
}: {
  admin: SupabaseClient;
  referenceDate?: Date;
}): Promise<AlertSummary> {
  const today = getJakartaDateKey(referenceDate);
  const tomorrow = format(addDays(parseISO(today), 1), "yyyy-MM-dd");
  const [year, month] = today.split("-").map(Number);
  const firstDay = `${year}-${String(month).padStart(2, "0")}-01`;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonthKey = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;

  const [budgetResult, expenseResult, telegramResult, plannedResult] =
    await Promise.all([
      admin
        .from("budget_plans")
        .select(budgetPlanSelect)
        .eq("month", month)
        .eq("year", year)
        .eq("is_active", true),
      admin
        .from("expenses")
        .select("user_id, amount, category_id, status, transaction_date")
        .in("status", ["confirmed", "needs_review"])
        .gte("transaction_date", firstDay)
        .lt("transaction_date", nextMonthKey),
      admin
        .from("telegram_users")
        .select("user_id, telegram_chat_id")
        .eq("is_allowed", true)
        .not("telegram_chat_id", "is", null),
      admin
        .from("planned_expenses")
        .select(plannedExpenseSelect)
        .eq("status", "planned")
        .in("planned_date", [today, tomorrow]),
    ]);

  const queryError =
    budgetResult.error ??
    expenseResult.error ??
    telegramResult.error ??
    plannedResult.error;

  if (queryError) {
    throw queryError;
  }

  const budgets = (budgetResult.data ?? []).map(normalizeBudgetPlan);
  const expenses = (expenseResult.data ?? []) as ExpenseRow[];
  const plannedExpenses = (plannedResult.data ?? []).map(
    normalizePlannedExpense,
  );
  const telegramUsers = (telegramResult.data ?? []) as TelegramUserRow[];
  const budgetsByUser = groupByUser<BudgetPlan>(budgets);
  const expensesByUser = groupByUser(expenses);
  const telegramByUser = new Map(
    telegramUsers.map((row) => [row.user_id, String(row.telegram_chat_id)]),
  );
  const summary: AlertSummary = {
    budgets_checked: budgets.length,
    planned_expenses_checked: plannedExpenses.length,
    sent: 0,
    skipped_duplicate: 0,
    skipped_without_telegram: 0,
    failed: 0,
  };

  for (const [userId, userBudgets] of budgetsByUser) {
    const chatId = telegramByUser.get(userId);

    if (!chatId) {
      summary.skipped_without_telegram += userBudgets.length;
      continue;
    }

    const overview = calculateBudgetOverview({
      budgets: userBudgets,
      expenses: expensesByUser.get(userId) ?? [],
      month,
      year,
    });
    const progress = [
      ...(overview.global ? [overview.global] : []),
      ...overview.categories,
    ];

    for (const budget of progress) {
      const alertType = getBudgetAlertType(budget);

      if (!alertType) {
        continue;
      }

      try {
        const result = await reserveAndSendAlert({
          admin,
          alert: {
            alertType,
            budgetId: budget.id,
            chatId,
            message: buildBudgetAlertMessage(budget),
            month,
            userId,
            year,
          },
        });
        summary[result === "sent" ? "sent" : "skipped_duplicate"] += 1;
      } catch (error) {
        console.error("Budget Telegram alert failed", error);
        summary.failed += 1;
      }
    }
  }

  for (const plannedExpense of plannedExpenses) {
    const chatId = telegramByUser.get(plannedExpense.user_id);

    if (!chatId) {
      summary.skipped_without_telegram += 1;
      continue;
    }

    const alertType = getPlannedAlertType(plannedExpense, referenceDate);

    if (!alertType) {
      continue;
    }

    try {
      const result = await reserveAndSendAlert({
        admin,
        alert: {
          alertType,
          chatId,
          message: buildPlannedExpenseAlertMessage(
            plannedExpense,
            alertType,
          ),
          month: plannedExpense.month,
          plannedExpenseId: plannedExpense.id,
          userId: plannedExpense.user_id,
          year: plannedExpense.year,
        },
      });
      summary[result === "sent" ? "sent" : "skipped_duplicate"] += 1;
    } catch (error) {
      console.error("Planned expense Telegram alert failed", error);
      summary.failed += 1;
    }
  }

  return summary;
}

export function plannedExpensesDueForAlert({
  plannedExpenses,
  referenceDate = new Date(),
}: {
  plannedExpenses: PlannedExpense[];
  referenceDate?: Date;
}) {
  return plannedExpenses.filter(
    (plannedExpense) =>
      getPlannedAlertType(plannedExpense, referenceDate) !== null,
  );
}
