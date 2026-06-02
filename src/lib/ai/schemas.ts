import { z } from "zod";

export const aiActionTypes = [
  "create_expense",
  "create_expense_many",
  "update_expense",
  "delete_expense",
  "confirm_expense",
  "ignore_expense",
  "list_expenses",
  "analytics_query",
  "create_or_update_budget",
  "delete_budget",
  "budget_query",
  "send_daily_summary",
  "send_weekly_summary",
  "generate_financial_insight",
  "ask_clarification",
  "no_action",
] as const;

export const aiActionTypeSchema = z.enum(aiActionTypes);
export const chatChannelSchema = z.enum(["telegram", "whatsapp"]);
export const expenseStatusSchema = z.enum([
  "confirmed",
  "needs_review",
  "ignored",
  "ocr_failed",
  "parser_failed",
]);
export const expenseSourceSchema = z.enum([
  "manual",
  "telegram_command",
  "telegram_nlp",
  "telegram_ai",
  "whatsapp_ai",
  "telegram_receipt_ocr",
  "gmail",
]);

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal harus memakai format YYYY-MM-DD.");

export const monthDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-01$/, "Bulan harus memakai tanggal pertama YYYY-MM-01.");

const nullableText = (maxLength: number) =>
  z.string().trim().min(1).max(maxLength).nullable();

export const aiExpenseDraftSchema = z
  .object({
    amount: z.number().positive().max(999_999_999_999),
    merchant: nullableText(120),
    description: nullableText(500),
    category_slug: nullableText(80),
    transaction_date: isoDateSchema.nullable(),
  })
  .strict();

export const expenseSearchFiltersSchema = z
  .object({
    query: nullableText(200),
    merchant: nullableText(120),
    amount: z.number().positive().max(999_999_999_999).nullable(),
    category_slug: nullableText(80),
    source: expenseSourceSchema.nullable(),
    status: expenseStatusSchema.nullable(),
    date_from: isoDateSchema.nullable(),
    date_to: isoDateSchema.nullable(),
  })
  .strict();

export const expenseUpdateFieldsSchema = z
  .object({
    amount: z.number().positive().max(999_999_999_999).nullable(),
    merchant: nullableText(120),
    description: nullableText(500),
    category_slug: nullableText(80),
    transaction_date: isoDateSchema.nullable(),
    status: z.enum(["confirmed", "needs_review", "ignored"]).nullable(),
  })
  .strict();

export const aiBudgetDraftSchema = z
  .object({
    category_slug: nullableText(80),
    month: monthDateSchema.nullable(),
    limit_amount: z.number().positive().max(999_999_999_999).nullable(),
    currency: z.string().regex(/^[A-Z]{3}$/),
    alert_threshold: z.number().positive().max(1),
  })
  .strict();

export const assistantDecisionSchema = z
  .object({
    action_type: aiActionTypeSchema,
    confidence: z.number().min(0).max(1),
    requires_confirmation: z.boolean(),
    clarification_question: nullableText(500),
    expense_items: z.array(aiExpenseDraftSchema).max(20),
    search_filters: expenseSearchFiltersSchema.nullable(),
    update_fields: expenseUpdateFieldsSchema.nullable(),
    budget: aiBudgetDraftSchema.nullable(),
    response_message: nullableText(1000),
  })
  .strict();

function withoutSchemaMeta(schema: Record<string, unknown>) {
  const result = { ...schema };
  delete result.$schema;
  return result;
}

export const assistantOutputJsonSchema = withoutSchemaMeta(
  z.toJSONSchema(assistantDecisionSchema),
);

export type AiActionType = z.infer<typeof aiActionTypeSchema>;
export type AssistantDecision = z.infer<typeof assistantDecisionSchema>;
export type ChatChannel = z.infer<typeof chatChannelSchema>;
export type ExpenseSearchFilters = z.infer<typeof expenseSearchFiltersSchema>;
export type ExpenseUpdateFields = z.infer<typeof expenseUpdateFieldsSchema>;
