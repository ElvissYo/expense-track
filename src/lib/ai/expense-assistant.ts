import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  executeAssistantDecision,
  executePendingActionReply,
  type AssistantExecutionContext,
  type AssistantExecutionResult,
} from "@/lib/ai/action-executor";
import {
  currentMonthDate,
  resolveIndonesianDateRange,
  type ResolvedDateRange,
} from "@/lib/ai/date-resolver";
import {
  assistantDecisionSchema,
  assistantOutputJsonSchema,
  type AssistantDecision,
  type ChatChannel,
  type ExpenseSearchFilters,
} from "@/lib/ai/schemas";
import { parseNaturalLanguageExpenses } from "@/lib/parsers/natural-language";

const completionResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable(),
          refusal: z.string().optional(),
        }),
      }),
    )
    .min(1),
});

type ExpenseAssistantInput = {
  admin: SupabaseClient;
  channel: ChatChannel;
  chatId: string;
  externalMessageId?: string | null;
  messageText: string;
  now?: Date;
  userId: string;
};

const searchableActions = new Set([
  "update_expense",
  "delete_expense",
  "confirm_expense",
  "ignore_expense",
  "list_expenses",
  "analytics_query",
]);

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

function clarificationDecision(question: string): AssistantDecision {
  return {
    action_type: "ask_clarification",
    budget: null,
    clarification_question: question,
    confidence: 1,
    expense_items: [],
    requires_confirmation: false,
    response_message: null,
    search_filters: null,
    update_fields: null,
  };
}

export function parseAssistantModelContent(content: string) {
  return assistantDecisionSchema.parse(JSON.parse(content));
}

function ruleBasedFallback(
  messageText: string,
  resolvedDate: ResolvedDateRange,
): AssistantDecision {
  const parserText = messageText
    .replace(/\b(?:hari ini|kemarin)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const parsed = parseNaturalLanguageExpenses(parserText);

  if (!parsed.success) {
    return clarificationDecision(
      "Saya belum memahami permintaannya. Contoh pencatatan: ayam 20k sama cabe 5k.",
    );
  }

  const transactionDate =
    resolvedDate.kind === "resolved" && resolvedDate.dateFrom === resolvedDate.dateTo
      ? resolvedDate.dateFrom
      : null;

  return {
    action_type: parsed.items.length > 1 ? "create_expense_many" : "create_expense",
    budget: null,
    clarification_question: null,
    confidence: Math.min(...parsed.items.map((item) => item.parserConfidence)),
    expense_items: parsed.items.map((item) => ({
      amount: item.amount,
      category_slug: item.categorySlug,
      description: item.description,
      merchant: item.description,
      transaction_date: transactionDate,
    })),
    requires_confirmation: false,
    response_message: null,
    search_filters: null,
    update_fields: null,
  };
}

function normalizeDecisionDates(
  decision: AssistantDecision,
  resolvedDate: ResolvedDateRange,
  now: Date,
) {
  if (resolvedDate.kind !== "resolved") {
    return decision;
  }

  if (
    (decision.action_type === "create_expense" ||
      decision.action_type === "create_expense_many") &&
    resolvedDate.dateFrom !== resolvedDate.dateTo
  ) {
    return clarificationDecision(
      "Tanggal transaksinya belum spesifik. Tolong sebutkan tanggal yang tepat.",
    );
  }

  const normalized: AssistantDecision = {
    ...decision,
    expense_items: decision.expense_items.map((item) => ({
      ...item,
      transaction_date:
        resolvedDate.dateFrom === resolvedDate.dateTo
          ? resolvedDate.dateFrom
          : item.transaction_date,
    })),
  };

  if (searchableActions.has(normalized.action_type)) {
    normalized.search_filters = {
      ...(normalized.search_filters ?? emptySearchFilters()),
      date_from: resolvedDate.dateFrom,
      date_to: resolvedDate.dateTo,
    };
  }

  if (normalized.budget) {
    normalized.budget = {
      ...normalized.budget,
      month:
        normalized.budget.month ??
        (resolvedDate.label === "bulan ini"
          ? currentMonthDate(now)
          : `${resolvedDate.dateFrom.slice(0, 8)}01`),
    };
  }

  return normalized;
}

function buildSystemPrompt({
  now,
  resolvedDate,
}: {
  now: Date;
  resolvedDate: ResolvedDateRange;
}) {
  return [
    "You are an intent classifier for an Indonesian personal finance assistant.",
    "Return JSON only and follow the supplied JSON Schema exactly.",
    `Reference timestamp: ${now.toISOString()}. Timezone: Asia/Jakarta.`,
    `Deterministic date resolver result: ${JSON.stringify(resolvedDate)}.`,
    "Use these category slugs: food-beverage, transport, shopping, bills, subscription, health, education, entertainment, transfer, other.",
    "Never invent analytics totals, percentages, database records, or expense IDs. The server queries the database.",
    "For update, delete, status changes, list, and analytics: provide search_filters, never an expense ID.",
    "For create: extract each expense into expense_items. Use needs-review semantics; the server decides persistence status.",
    "For budget actions: fill budget. Use month YYYY-MM-01. Use null for unknown values.",
    "For unclear dates or merchants: use ask_clarification.",
    "Every schema field is required. Use null or [] when a field does not apply.",
  ].join("\n");
}

async function classifyWithAi({
  messageText,
  now,
  resolvedDate,
}: {
  messageText: string;
  now: Date;
  resolvedDate: ResolvedDateRange;
}) {
  const apiKey = process.env.AI_API_KEY ?? process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("AI API key is not configured.");
  }

  const baseUrl = (process.env.AI_BASE_URL ?? "https://api.openai.com/v1").replace(
    /\/+$/,
    "",
  );
  const model = process.env.AI_MODEL ?? "gpt-4o-mini";
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: "system",
          content: buildSystemPrompt({ now, resolvedDate }),
        },
        {
          role: "user",
          content: messageText,
        },
      ],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "expense_assistant_action",
          strict: true,
          schema: assistantOutputJsonSchema,
        },
      },
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    throw new Error(`AI request failed with status ${response.status}.`);
  }

  const completion = completionResponseSchema.parse(await response.json());
  const message = completion.choices[0].message;

  if (message.refusal) {
    throw new Error("AI request was refused.");
  }

  if (!message.content) {
    throw new Error("AI response did not contain structured content.");
  }

  return {
    decision: parseAssistantModelContent(message.content),
    model,
  };
}

async function recordConversation({
  admin,
  channel,
  chatId,
  externalMessageId,
  messageText,
  role,
  userId,
}: {
  admin: SupabaseClient;
  channel: ChatChannel;
  chatId: string;
  externalMessageId?: string | null;
  messageText: string;
  role: "user" | "assistant";
  userId: string;
}) {
  const { data, error } = await admin
    .from("ai_conversations")
    .insert({
      user_id: userId,
      channel,
      chat_id: chatId,
      external_message_id: externalMessageId ?? null,
      role,
      message_text: messageText.slice(0, 5000),
    })
    .select("id")
    .single();

  if (error?.code === "23505") {
    return null;
  }

  if (error || !data) {
    throw new Error("AI conversation insert failed.");
  }

  return String(data.id);
}

async function recordAssistantReply(
  input: ExpenseAssistantInput,
  result: AssistantExecutionResult,
) {
  await recordConversation({
    admin: input.admin,
    channel: input.channel,
    chatId: input.chatId,
    messageText: result.message,
    role: "assistant",
    userId: input.userId,
  });
}

export async function processExpenseAssistantMessage(
  input: ExpenseAssistantInput,
) {
  const messageText = input.messageText.trim();

  if (!messageText) {
    return {
      actionType: "ask_clarification",
      message: "Tulis pesan pengeluaran atau pertanyaan finance terlebih dahulu.",
      status: "clarification",
    } satisfies AssistantExecutionResult;
  }

  const conversationId = await recordConversation({
    admin: input.admin,
    channel: input.channel,
    chatId: input.chatId,
    externalMessageId: input.externalMessageId,
    messageText,
    role: "user",
    userId: input.userId,
  });

  if (!conversationId) {
    return {
      actionType: "no_action",
      message: "Pesan ini sudah pernah diproses.",
      status: "no_action",
    } satisfies AssistantExecutionResult;
  }

  const now = input.now ?? new Date();
  const context: AssistantExecutionContext = {
    admin: input.admin,
    channel: input.channel,
    chatId: input.chatId,
    conversationId,
    externalMessageId: input.externalMessageId,
    now,
    rawText: messageText,
    userId: input.userId,
  };
  const pendingResult = await executePendingActionReply(context);

  if (pendingResult) {
    await recordAssistantReply(input, pendingResult);
    return pendingResult;
  }

  const resolvedDate = resolveIndonesianDateRange(messageText, now);

  if (resolvedDate.kind === "ambiguous") {
    const result = await executeAssistantDecision(
      context,
      clarificationDecision(
        `${resolvedDate.reason} Tolong sebutkan tanggal lengkap, misalnya 12 Mei.`,
      ),
    );
    await recordAssistantReply(input, result);
    return result;
  }

  let decision: AssistantDecision;
  let model = "rule-based-fallback";

  try {
    const classified = await classifyWithAi({
      messageText,
      now,
      resolvedDate,
    });
    decision = classified.decision;
    model = classified.model;
  } catch (error) {
    console.error("AI classification failed; using rule-based fallback", error);
    decision = ruleBasedFallback(messageText, resolvedDate);
  }

  context.model = model;
  const result = await executeAssistantDecision(
    context,
    normalizeDecisionDates(decision, resolvedDate, now),
  );
  await recordAssistantReply(input, result);
  return result;
}
