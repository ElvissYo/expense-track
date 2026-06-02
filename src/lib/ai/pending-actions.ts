import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AiActionType, ChatChannel } from "@/lib/ai/schemas";

const pendingExpenseChangesSchema = z
  .object({
    amount: z.number().positive().max(999_999_999_999).optional(),
    merchant: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().min(1).max(500).optional(),
    category_id: z.string().uuid().optional(),
    transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "Update payload is empty.");

export const pendingActionPayloadSchema = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z.literal("update_expense"),
      expense_id: z.string().uuid(),
      changes: pendingExpenseChangesSchema,
    })
    .strict(),
  z
    .object({
      kind: z.literal("delete_expense"),
      expense_id: z.string().uuid(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("set_expense_status"),
      expense_id: z.string().uuid(),
      status: z.enum(["confirmed", "ignored"]),
    })
    .strict(),
  z
    .object({
      kind: z.literal("delete_budget"),
      budget_id: z.string().uuid(),
    })
    .strict(),
]);

export type PendingActionPayload = z.infer<typeof pendingActionPayloadSchema>;

export type PendingAction = {
  id: string;
  action_type: AiActionType;
  proposed_payload: PendingActionPayload;
  matched_expense_ids: string[];
  status: "pending" | "confirmed" | "cancelled" | "expired" | "applied" | "failed";
  expires_at: string;
};

export function parsePendingActionReply(text: string) {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  if (/^(iya|ya|yes|y|betul|benar|confirm|konfirmasi|oke|ok|lanjut)$/.test(normalized)) {
    return "confirm" as const;
  }

  if (/^(batal|batalkan|cancel|tidak|nggak|ga|gak|no|n)$/.test(normalized)) {
    return "cancel" as const;
  }

  return null;
}

export async function createPendingAction({
  actionType,
  admin,
  channel,
  chatId,
  expiresInMinutes = 30,
  matchedExpenseIds = [],
  payload,
  userId,
}: {
  actionType: AiActionType;
  admin: SupabaseClient;
  channel: ChatChannel;
  chatId: string;
  expiresInMinutes?: number;
  matchedExpenseIds?: string[];
  payload: PendingActionPayload;
  userId: string;
}) {
  const validatedPayload = pendingActionPayloadSchema.parse(payload);
  const expiresAt = new Date(
    Date.now() + expiresInMinutes * 60 * 1000,
  ).toISOString();
  const { data, error } = await admin
    .from("ai_pending_actions")
    .insert({
      user_id: userId,
      channel,
      chat_id: chatId,
      action_type: actionType,
      proposed_payload: validatedPayload,
      matched_expense_ids: matchedExpenseIds,
      expires_at: expiresAt,
    })
    .select("id, action_type, proposed_payload, matched_expense_ids, status, expires_at")
    .single();

  if (error || !data) {
    throw new Error("Pending action insert failed.");
  }

  return {
    ...data,
    proposed_payload: pendingActionPayloadSchema.parse(data.proposed_payload),
  } as PendingAction;
}

export async function findLatestPendingAction({
  admin,
  channel,
  chatId,
  userId,
}: {
  admin: SupabaseClient;
  channel: ChatChannel;
  chatId: string;
  userId: string;
}) {
  const now = new Date().toISOString();
  const { error: expireError } = await admin
    .from("ai_pending_actions")
    .update({ status: "expired" })
    .eq("user_id", userId)
    .eq("channel", channel)
    .eq("chat_id", chatId)
    .eq("status", "pending")
    .lte("expires_at", now);

  if (expireError) {
    throw new Error("Pending action expiry failed.");
  }

  const { data, error } = await admin
    .from("ai_pending_actions")
    .select("id, action_type, proposed_payload, matched_expense_ids, status, expires_at")
    .eq("user_id", userId)
    .eq("channel", channel)
    .eq("chat_id", chatId)
    .eq("status", "pending")
    .gt("expires_at", now)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("Pending action query failed.");
  }

  return data
    ? ({
        ...data,
        proposed_payload: pendingActionPayloadSchema.parse(data.proposed_payload),
      } as PendingAction)
    : null;
}

export async function updatePendingActionStatus({
  admin,
  errorMessage,
  id,
  status,
  userId,
}: {
  admin: SupabaseClient;
  errorMessage?: string | null;
  id: string;
  status: PendingAction["status"];
  userId: string;
}) {
  const { error } = await admin
    .from("ai_pending_actions")
    .update({
      error_message: errorMessage ?? null,
      status,
    })
    .eq("id", id)
    .eq("user_id", userId);

  if (error) {
    throw new Error("Pending action status update failed.");
  }
}
