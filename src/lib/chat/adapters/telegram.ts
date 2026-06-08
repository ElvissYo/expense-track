import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { classifyTelegramText } from "@/lib/chat/adapters/telegram-routing";
import { formatJakartaDate } from "@/lib/dates";
import { parseTelegramExpenseCommand } from "@/lib/parsers/telegram-command";
import { processTelegramReceipt } from "@/lib/telegram/process-receipt";
import { processTelegramSmartExpenseText } from "@/lib/telegram/process-smart-expense-text";
import type { TelegramUpdate } from "@/types/telegram";

export const telegramUpdateSchema = z.object({
  update_id: z.number().int().safe(),
  message: z
    .object({
      message_id: z.number().int().safe(),
      from: z
        .object({
          id: z.number().int().safe(),
          username: z.string().optional(),
        })
        .optional(),
      chat: z.object({
        id: z.number().int().safe(),
        type: z
          .enum(["private", "group", "supergroup", "channel"])
          .default("private"),
      }),
      date: z.number().int().safe(),
      text: z.string().optional(),
      photo: z
        .array(
          z.object({
            file_id: z.string(),
            file_unique_id: z.string(),
            width: z.number().int().nonnegative(),
            height: z.number().int().nonnegative(),
            file_size: z.number().int().positive().optional(),
          }),
        )
        .optional(),
    })
    .optional(),
});

export type TelegramAdapterResult =
  | { kind: "acknowledge" }
  | { kind: "reply"; chatId: number; text: string };

export function telegramHelpMessage() {
  return [
    "Expense Tracker",
    "",
    "Kirim chat pengeluaran natural, misalnya:",
    "- ayam 20k sama cabe 5k",
    "- kemarin gojek 18 ribu",
    "",
    "Command lama tetap didukung:",
    "/expense 25000 food nasi padang",
  ].join("\n");
}

async function bindTelegramChat({
  admin,
  chatId,
  telegramUserId,
  username,
}: {
  admin: SupabaseClient;
  chatId: number;
  telegramUserId: string;
  username?: string;
}) {
  const { error } = await admin
    .from("telegram_users")
    .update({
      telegram_chat_id: chatId,
      username: username ?? null,
    })
    .eq("id", telegramUserId);

  if (error) {
    throw new Error("Telegram chat binding failed.");
  }
}

async function processLegacyExpenseCommand({
  admin,
  chatId,
  messageId,
  text,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  chatId: number;
  messageId: number;
  text: string;
  transactionDate: string;
  userId: string;
}) {
  const parsedCommand = parseTelegramExpenseCommand(text);

  if (!parsedCommand.success) {
    return parsedCommand.error;
  }

  const { data: category, error: categoryError } = await admin
    .from("categories")
    .select("id, name")
    .eq("slug", parsedCommand.data.categorySlug)
    .is("user_id", null)
    .single();

  if (categoryError || !category) {
    throw new Error("Telegram command category query failed.");
  }

  const { data: expense, error: expenseError } = await admin
    .from("expenses")
    .insert({
      user_id: userId,
      amount: parsedCommand.data.amount,
      currency: "IDR",
      category_id: category.id,
      description: parsedCommand.data.description,
      source: "telegram_command",
      status: "confirmed",
      transaction_date: transactionDate,
      raw_text: parsedCommand.data.rawText,
      external_id: `telegram:${chatId}:${messageId}`,
      parser_confidence: 1,
      parsed_items: [
        {
          amount: parsedCommand.data.amount,
          description: parsedCommand.data.description,
        },
      ],
      original_input_type: "telegram_command",
    })
    .select("id")
    .single();

  if (expenseError?.code === "23505") {
    return "Command ini sudah pernah diproses.";
  }

  if (expenseError || !expense) {
    throw new Error("Telegram command expense insert failed.");
  }

  return `Tercatat: ${parsedCommand.data.description} - Rp${parsedCommand.data.amount.toLocaleString("id-ID")} (${category.name}).`;
}

export async function handleTelegramUpdate({
  admin,
  update,
}: {
  admin: SupabaseClient;
  update: TelegramUpdate;
}): Promise<TelegramAdapterResult> {
  const { message } = update;

  if (!message?.from) {
    return { kind: "acknowledge" };
  }

  const { data: telegramUser, error: telegramUserError } = await admin
    .from("telegram_users")
    .select("id, user_id, telegram_chat_id, is_allowed")
    .eq("telegram_user_id", message.from.id)
    .maybeSingle();

  if (telegramUserError) {
    throw new Error("Telegram allowlist query failed.");
  }

  if (!telegramUser?.is_allowed) {
    return {
      kind: "reply",
      chatId: message.chat.id,
      text: "Telegram ID ini belum diizinkan untuk mencatat pengeluaran.",
    };
  }

  if (
    telegramUser.telegram_chat_id &&
    Number(telegramUser.telegram_chat_id) !== message.chat.id
  ) {
    return {
      kind: "reply",
      chatId: message.chat.id,
      text: "Chat ini tidak diizinkan untuk mencatat pengeluaran.",
    };
  }

  if (!telegramUser.telegram_chat_id) {
    await bindTelegramChat({
      admin,
      chatId: message.chat.id,
      telegramUserId: telegramUser.id,
      username: message.from.username,
    });
  }

  const transactionDate = formatJakartaDate(new Date(message.date * 1_000));

  if (message.photo?.length) {
    return {
      kind: "reply",
      chatId: message.chat.id,
      text: await processTelegramReceipt({
        admin,
        chatId: message.chat.id,
        messageId: message.message_id,
        photos: message.photo,
        transactionDate,
        userId: telegramUser.user_id,
      }),
    };
  }

  const text = message.text?.trim();
  const textRoute = classifyTelegramText(text);

  if (textRoute === "help") {
    return {
      kind: "reply",
      chatId: message.chat.id,
      text: telegramHelpMessage(),
    };
  }

  if (textRoute === "legacy_expense") {
    return {
      kind: "reply",
      chatId: message.chat.id,
      text: await processLegacyExpenseCommand({
        admin,
        chatId: message.chat.id,
        messageId: message.message_id,
        text: text!,
        transactionDate,
        userId: telegramUser.user_id,
      }),
    };
  }

  if (textRoute === "smart_expense") {
    return {
      kind: "reply",
      chatId: message.chat.id,
      text: await processTelegramSmartExpenseText({
        admin,
        chatId: message.chat.id,
        messageId: message.message_id,
        rawText: text!,
        referenceDate: new Date(message.date * 1_000),
        transactionDate,
        userId: telegramUser.user_id,
      }),
    };
  }

  return {
    kind: "reply",
    chatId: message.chat.id,
    text: telegramHelpMessage(),
  };
}
