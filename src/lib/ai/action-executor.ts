import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatJakartaDate } from "@/lib/dates";
import { inferCategory } from "@/lib/parsers/category-inference";
import {
  createOrUpdateMonthlyBudget,
  deleteMonthlyBudget,
  findMonthlyBudget,
  formatRupiah,
  getMonthlyBudgetProgress,
} from "@/lib/budgets/budget-service";
import { findAvailableCategory } from "@/lib/categories";
import {
  formatExpenseCandidate,
  searchAllExpenses,
  searchExpenses,
  type ExpenseSearchResult,
} from "@/lib/ai/expense-search";
import {
  createPendingAction,
  findLatestPendingAction,
  parsePendingActionReply,
  updatePendingActionStatus,
  type PendingActionPayload,
} from "@/lib/ai/pending-actions";
import {
  type AiActionType,
  type AssistantDecision,
  type ChatChannel,
  type ExpenseSearchFilters,
  type ExpenseUpdateFields,
} from "@/lib/ai/schemas";
import { currentMonthDate } from "@/lib/ai/date-resolver";

type AiActionLogStatus =
  | "proposed"
  | "pending_confirmation"
  | "applied"
  | "cancelled"
  | "failed"
  | "clarification"
  | "no_action";

export type AssistantExecutionContext = {
  admin: SupabaseClient;
  userId: string;
  channel: ChatChannel;
  chatId: string;
  conversationId?: string | null;
  externalMessageId?: string | null;
  model?: string | null;
  now?: Date;
  rawText: string;
};

export type AssistantExecutionResult = {
  actionType: AiActionType;
  message: string;
  pendingActionId?: string;
  status: AiActionLogStatus;
};

function emptySearchFilters(): ExpenseSearchFilters {
  return {
    amount: null,
    category_slug: null,
    date_from: null,
    date_to: null,
    merchant: null,
    query: null,
    source: null,
    status: null,
  };
}

function hasSearchConstraint(filters: ExpenseSearchFilters | null) {
  return Boolean(filters && Object.values(filters).some((value) => value !== null));
}

async function createActionLog({
  actionType,
  aiPayload,
  context,
  pendingActionId,
}: {
  actionType: AiActionType;
  aiPayload: Record<string, unknown>;
  context: AssistantExecutionContext;
  pendingActionId?: string;
}) {
  const { data, error } = await context.admin
    .from("ai_action_logs")
    .insert({
      user_id: context.userId,
      conversation_id: context.conversationId ?? null,
      pending_action_id: pendingActionId ?? null,
      channel: context.channel,
      chat_id: context.chatId,
      action_type: actionType,
      status: "proposed",
      ai_payload: aiPayload,
      model: context.model ?? null,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error("AI action audit log insert failed.");
  }

  return String(data.id);
}

async function finishActionLog({
  admin,
  errorMessage,
  id,
  pendingActionId,
  resultPayload = {},
  status,
}: {
  admin: SupabaseClient;
  errorMessage?: string | null;
  id: string;
  pendingActionId?: string;
  resultPayload?: Record<string, unknown>;
  status: AiActionLogStatus;
}) {
  const { error } = await admin
    .from("ai_action_logs")
    .update({
      error_message: errorMessage ?? null,
      pending_action_id: pendingActionId ?? null,
      result_payload: resultPayload,
      status,
    })
    .eq("id", id);

  if (error) {
    throw new Error("AI action audit log update failed.");
  }
}

function candidateList(expenses: ExpenseSearchResult[]) {
  return expenses.map((expense, index) => `${index + 1}. ${formatExpenseCandidate(expense)}`);
}

function describeChanges(changes: Record<string, unknown>) {
  const labels: string[] = [];

  if (typeof changes.amount === "number") {
    labels.push(`nominal menjadi ${formatRupiah(changes.amount)}`);
  }

  if (typeof changes.merchant === "string") {
    labels.push(`merchant menjadi ${changes.merchant}`);
  }

  if (typeof changes.description === "string") {
    labels.push(`deskripsi menjadi ${changes.description}`);
  }

  if (typeof changes.transaction_date === "string") {
    labels.push(`tanggal menjadi ${changes.transaction_date}`);
  }

  if (typeof changes.category_id === "string") {
    labels.push("kategori diperbarui");
  }

  return labels.join(", ");
}

async function buildExpenseChanges(
  context: AssistantExecutionContext,
  updateFields: ExpenseUpdateFields,
) {
  const changes: {
    amount?: number;
    merchant?: string;
    description?: string;
    category_id?: string;
    transaction_date?: string;
  } = {};

  if (updateFields.amount !== null) {
    changes.amount = updateFields.amount;
  }

  if (updateFields.merchant !== null) {
    changes.merchant = updateFields.merchant;
  }

  if (updateFields.description !== null) {
    changes.description = updateFields.description;
  }

  if (updateFields.transaction_date !== null) {
    changes.transaction_date = updateFields.transaction_date;
  }

  if (updateFields.category_slug !== null) {
    const category = await findAvailableCategory(
      context.admin,
      context.userId,
      updateFields.category_slug,
    );
    changes.category_id = category.id;
  }

  return changes;
}

async function createExpenses(
  context: AssistantExecutionContext,
  decision: AssistantDecision,
) {
  if (decision.expense_items.length === 0) {
    return {
      message: "Nominal dan deskripsi pengeluaran belum terbaca. Tolong kirim ulang dengan nominalnya.",
      status: "clarification" as const,
    };
  }

  const rows = await Promise.all(
    decision.expense_items.map(async (item, index) => {
      const description = item.description ?? item.merchant ?? "Pengeluaran";
      const inferredCategory = inferCategory(description);
      const category = await findAvailableCategory(
        context.admin,
        context.userId,
        item.category_slug ?? inferredCategory.slug,
      );

      return {
        user_id: context.userId,
        amount: item.amount,
        currency: "IDR",
        merchant: item.merchant ?? null,
        category_id: category.id,
        description,
        source: `${context.channel}_ai`,
        status: "needs_review",
        transaction_date:
          item.transaction_date ?? formatJakartaDate(context.now ?? new Date()),
        raw_text: context.rawText,
        external_id: context.externalMessageId
          ? `${context.channel}:${context.chatId}:${context.externalMessageId}:ai:${index}`
          : null,
        parser_confidence: decision.confidence,
        parsed_items: [item],
        original_input_type:
          context.channel === "telegram" ? "telegram_text" : "whatsapp_text",
      };
    }),
  );
  const { error } = await context.admin.from("expenses").insert(rows);

  if (error?.code === "23505") {
    return {
      message: "Pesan ini sudah pernah diproses.",
      status: "no_action" as const,
    };
  }

  if (error) {
    throw new Error("AI expense insert failed.");
  }

  return {
    message: [
      "Masuk ke antrean review:",
      ...rows.map(
        (row) =>
          `- ${row.description}: ${formatRupiah(row.amount)} (${row.transaction_date})`,
      ),
      "",
      "Buka dashboard untuk konfirmasi atau abaikan.",
    ].join("\n"),
    status: "applied" as const,
  };
}

async function createExpenseMutationPendingAction({
  actionType,
  context,
  decision,
  payloadForExpense,
  prompt,
}: {
  actionType: "update_expense" | "delete_expense" | "confirm_expense" | "ignore_expense";
  context: AssistantExecutionContext;
  decision: AssistantDecision;
  payloadForExpense: (expense: ExpenseSearchResult) => Promise<PendingActionPayload>;
  prompt: (expense: ExpenseSearchResult, payload: PendingActionPayload) => string;
}) {
  if (!hasSearchConstraint(decision.search_filters)) {
    return {
      message: "Tolong sebutkan tanggal, merchant, atau nominal transaksi yang ingin diubah.",
      status: "clarification" as const,
    };
  }

  const expenses = await searchExpenses({
    admin: context.admin,
    filters: decision.search_filters ?? emptySearchFilters(),
    limit: 5,
    userId: context.userId,
  });

  if (expenses.length === 0) {
    return {
      message: "Saya belum menemukan transaksi yang cocok. Tolong sebutkan tanggal, merchant, atau nominal yang lebih spesifik.",
      status: "clarification" as const,
    };
  }

  if (expenses.length > 1) {
    return {
      message: [
        "Saya menemukan beberapa transaksi yang mungkin cocok:",
        ...candidateList(expenses),
        "",
        "Tolong sebutkan transaksi yang dimaksud dengan lebih spesifik.",
      ].join("\n"),
      status: "clarification" as const,
    };
  }

  const [expense] = expenses;
  const payload = await payloadForExpense(expense);
  const pending = await createPendingAction({
    actionType,
    admin: context.admin,
    channel: context.channel,
    chatId: context.chatId,
    matchedExpenseIds: [expense.id],
    payload,
    userId: context.userId,
  });

  return {
    message: prompt(expense, payload),
    pendingActionId: pending.id,
    status: "pending_confirmation" as const,
  };
}

async function executeListExpenses(
  context: AssistantExecutionContext,
  decision: AssistantDecision,
) {
  const expenses = await searchExpenses({
    admin: context.admin,
    filters: decision.search_filters ?? emptySearchFilters(),
    limit: 30,
    userId: context.userId,
  });

  if (expenses.length === 0) {
    return "Tidak ada transaksi yang cocok.";
  }

  return [
    `Ditemukan ${expenses.length} transaksi:`,
    ...candidateList(expenses),
  ].join("\n");
}

async function executeAnalyticsQuery(
  context: AssistantExecutionContext,
  decision: AssistantDecision,
) {
  const filters = {
    ...(decision.search_filters ?? emptySearchFilters()),
    status: decision.search_filters?.status ?? ("confirmed" as const),
  };
  const expenses = await searchAllExpenses({
    admin: context.admin,
    filters,
    userId: context.userId,
  });
  const total = expenses.reduce((sum, expense) => sum + (expense.amount ?? 0), 0);

  return `Total ${expenses.length} transaksi yang cocok: ${formatRupiah(total)}.`;
}

async function executeBudgetAction(
  context: AssistantExecutionContext,
  decision: AssistantDecision,
) {
  const budget = decision.budget;
  const month = budget?.month ?? currentMonthDate(context.now);

  if (!budget?.category_slug) {
    return {
      message: "Kategori budget belum jelas. Contoh: buat budget makan bulan ini 1,5 juta.",
      status: "clarification" as const,
    };
  }

  if (decision.action_type === "create_or_update_budget") {
    if (!budget.limit_amount) {
      return {
        message: "Nominal budget belum disebutkan.",
        status: "clarification" as const,
      };
    }

    const savedBudget = await createOrUpdateMonthlyBudget({
      admin: context.admin,
      alertThreshold: budget.alert_threshold,
      categorySlug: budget.category_slug,
      currency: budget.currency,
      limitAmount: budget.limit_amount,
      month,
      userId: context.userId,
    });

    return {
      message: `Budget ${savedBudget.category.name} untuk ${month.slice(0, 7)} disimpan: ${formatRupiah(savedBudget.limit_amount)}.`,
      status: "applied" as const,
    };
  }

  if (decision.action_type === "budget_query") {
    const progress = await getMonthlyBudgetProgress({
      admin: context.admin,
      categorySlug: budget.category_slug,
      month,
      userId: context.userId,
    });
    const [item] = progress;

    if (!item) {
      return {
        message: `Budget ${budget.category_slug} untuk ${month.slice(0, 7)} belum dibuat.`,
        status: "no_action" as const,
      };
    }

    return {
      message: `Budget ${item.category?.name ?? budget.category_slug} ${month.slice(0, 7)} ${formatRupiah(item.limit_amount)}. Sudah terpakai ${formatRupiah(item.spentAmount)}, sisa ${formatRupiah(item.remainingAmount)} (${item.usedPercentage}%).`,
      status: "no_action" as const,
    };
  }

  const savedBudget = await findMonthlyBudget({
    admin: context.admin,
    categorySlug: budget.category_slug,
    month,
    userId: context.userId,
  });

  if (!savedBudget) {
    return {
      message: `Budget ${budget.category_slug} untuk ${month.slice(0, 7)} tidak ditemukan.`,
      status: "clarification" as const,
    };
  }

  const pending = await createPendingAction({
    actionType: "delete_budget",
    admin: context.admin,
    channel: context.channel,
    chatId: context.chatId,
    payload: {
      kind: "delete_budget",
      budget_id: savedBudget.id,
    },
    userId: context.userId,
  });

  return {
    message: `Hapus budget ${savedBudget.category.name} ${month.slice(0, 7)} sebesar ${formatRupiah(savedBudget.limit_amount)}? Balas iya untuk konfirmasi atau batal.`,
    pendingActionId: pending.id,
    status: "pending_confirmation" as const,
  };
}

export async function executeAssistantDecision(
  context: AssistantExecutionContext,
  decision: AssistantDecision,
): Promise<AssistantExecutionResult> {
  const logId = await createActionLog({
    actionType: decision.action_type,
    aiPayload: decision,
    context,
  });

  try {
    let result:
      | { message: string; pendingActionId?: string; status: AiActionLogStatus }
      | undefined;

    switch (decision.action_type) {
      case "create_expense":
      case "create_expense_many":
        result = await createExpenses(context, decision);
        break;
      case "update_expense":
        if (
          !decision.update_fields ||
          ![
            decision.update_fields.amount,
            decision.update_fields.category_slug,
            decision.update_fields.description,
            decision.update_fields.merchant,
            decision.update_fields.transaction_date,
          ].some((value) => value !== null)
        ) {
          result = {
            message: "Perubahan transaksi belum jelas. Tolong sebutkan nilai yang perlu diubah.",
            status: "clarification",
          };
          break;
        }

        result = await createExpenseMutationPendingAction({
          actionType: "update_expense",
          context,
          decision,
          payloadForExpense: async (expense) => ({
            kind: "update_expense",
            expense_id: expense.id,
            changes: await buildExpenseChanges(context, decision.update_fields!),
          }),
          prompt: (expense, payload) => {
            const changes =
              payload.kind === "update_expense"
                ? describeChanges(payload.changes)
                : "data diperbarui";
            return `Saya menemukan ${formatExpenseCandidate(expense)}. Ubah ${changes}? Balas iya untuk konfirmasi atau batal.`;
          },
        });
        break;
      case "delete_expense":
        result = await createExpenseMutationPendingAction({
          actionType: "delete_expense",
          context,
          decision,
          payloadForExpense: async (expense) => ({
            kind: "delete_expense",
            expense_id: expense.id,
          }),
          prompt: (expense) =>
            `Hapus transaksi ${formatExpenseCandidate(expense)}? Balas iya untuk konfirmasi atau batal.`,
        });
        break;
      case "confirm_expense":
      case "ignore_expense":
        result = await createExpenseMutationPendingAction({
          actionType: decision.action_type,
          context,
          decision,
          payloadForExpense: async (expense) => ({
            kind: "set_expense_status",
            expense_id: expense.id,
            status:
              decision.action_type === "confirm_expense" ? "confirmed" : "ignored",
          }),
          prompt: (expense) =>
            `${decision.action_type === "confirm_expense" ? "Konfirmasi" : "Abaikan"} transaksi ${formatExpenseCandidate(expense)}? Balas iya untuk melanjutkan atau batal.`,
        });
        break;
      case "list_expenses":
        result = {
          message: await executeListExpenses(context, decision),
          status: "no_action",
        };
        break;
      case "analytics_query":
        result = {
          message: await executeAnalyticsQuery(context, decision),
          status: "no_action",
        };
        break;
      case "create_or_update_budget":
      case "budget_query":
      case "delete_budget":
        result = await executeBudgetAction(context, decision);
        break;
      case "send_daily_summary":
      case "send_weekly_summary":
        result = {
          message: "Pengiriman summary akan diaktifkan pada Phase E.",
          status: "no_action",
        };
        break;
      case "generate_financial_insight":
        result = {
          message: "Financial insight akan diaktifkan pada Phase F.",
          status: "no_action",
        };
        break;
      case "ask_clarification":
        result = {
          message:
            decision.clarification_question ??
            "Saya perlu detail tambahan sebelum memproses permintaan ini.",
          status: "clarification",
        };
        break;
      case "no_action":
        result = {
          message:
            decision.response_message ??
            "Saya belum menemukan tindakan expense yang perlu dijalankan.",
          status: "no_action",
        };
        break;
    }

    await finishActionLog({
      admin: context.admin,
      id: logId,
      pendingActionId: result.pendingActionId,
      resultPayload: { message: result.message },
      status: result.status,
    });

    return {
      actionType: decision.action_type,
      ...result,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown AI action error";
    await finishActionLog({
      admin: context.admin,
      errorMessage: message.slice(0, 500),
      id: logId,
      status: "failed",
    });
    throw error;
  }
}

async function applyPendingPayload(
  context: AssistantExecutionContext,
  payload: PendingActionPayload,
) {
  if (payload.kind === "delete_budget") {
    const deleted = await deleteMonthlyBudget({
      admin: context.admin,
      budgetId: payload.budget_id,
      userId: context.userId,
    });

    if (!deleted) {
      throw new Error("Budget pending action target was not found.");
    }

    return "Budget berhasil dihapus.";
  }

  if (payload.kind === "delete_expense") {
    const { data, error } = await context.admin
      .from("expenses")
      .delete()
      .eq("id", payload.expense_id)
      .eq("user_id", context.userId)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      throw new Error("Expense pending delete failed.");
    }

    return "Transaksi berhasil dihapus.";
  }

  const changes =
    payload.kind === "update_expense"
      ? payload.changes
      : { status: payload.status };
  const { data, error } = await context.admin
    .from("expenses")
    .update(changes)
    .eq("id", payload.expense_id)
    .eq("user_id", context.userId)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    throw new Error("Expense pending update failed.");
  }

  return payload.kind === "set_expense_status"
    ? `Status transaksi diubah menjadi ${payload.status}.`
    : "Transaksi berhasil diperbarui.";
}

export async function executePendingActionReply(
  context: AssistantExecutionContext,
): Promise<AssistantExecutionResult | null> {
  const reply = parsePendingActionReply(context.rawText);

  if (!reply) {
    return null;
  }

  const pending = await findLatestPendingAction({
    admin: context.admin,
    channel: context.channel,
    chatId: context.chatId,
    userId: context.userId,
  });

  if (!pending) {
    return null;
  }

  const logId = await createActionLog({
    actionType: pending.action_type,
    aiPayload: {
      confirmation_reply: reply,
      pending_action_id: pending.id,
    },
    context,
    pendingActionId: pending.id,
  });

  if (reply === "cancel") {
    await updatePendingActionStatus({
      admin: context.admin,
      id: pending.id,
      status: "cancelled",
      userId: context.userId,
    });
    await finishActionLog({
      admin: context.admin,
      id: logId,
      pendingActionId: pending.id,
      resultPayload: { cancelled: true },
      status: "cancelled",
    });

    return {
      actionType: pending.action_type,
      message: "Dibatalkan. Tidak ada data yang diubah.",
      pendingActionId: pending.id,
      status: "cancelled",
    };
  }

  try {
    await updatePendingActionStatus({
      admin: context.admin,
      id: pending.id,
      status: "confirmed",
      userId: context.userId,
    });
    const message = await applyPendingPayload(context, pending.proposed_payload);
    await updatePendingActionStatus({
      admin: context.admin,
      id: pending.id,
      status: "applied",
      userId: context.userId,
    });
    await finishActionLog({
      admin: context.admin,
      id: logId,
      pendingActionId: pending.id,
      resultPayload: { applied: true },
      status: "applied",
    });

    return {
      actionType: pending.action_type,
      message,
      pendingActionId: pending.id,
      status: "applied",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown pending action error";
    await updatePendingActionStatus({
      admin: context.admin,
      errorMessage: message.slice(0, 500),
      id: pending.id,
      status: "failed",
      userId: context.userId,
    });
    await finishActionLog({
      admin: context.admin,
      errorMessage: message.slice(0, 500),
      id: logId,
      pendingActionId: pending.id,
      status: "failed",
    });
    throw error;
  }
}
