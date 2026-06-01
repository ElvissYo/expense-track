import { NextResponse } from "next/server";
import { z } from "zod";
import { formatJakartaDate } from "@/lib/dates";
import { parseNaturalLanguageExpenses } from "@/lib/parsers/natural-language";
import { parseTelegramExpenseCommand } from "@/lib/parsers/telegram-command";
import { secretsMatch } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { processTelegramReceipt } from "@/lib/telegram/process-receipt";

export const maxDuration = 60;

const telegramUpdateSchema = z.object({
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

function telegramReply(chatId: number, text: string) {
  return NextResponse.json({
    method: "sendMessage",
    chat_id: chatId,
    text,
  });
}

function helpMessage() {
  return [
    "Expense Tracker",
    "",
    "Catat pengeluaran dengan format:",
    "/expense 25000 food nasi padang",
    "",
    "Kategori: food, transport, shopping, bills, subscription, health, education, entertainment, transfer, other.",
  ].join("\n");
}

export async function POST(request: Request) {
  if (
    !secretsMatch(
      request.headers.get("x-telegram-bot-api-secret-token"),
      process.env.TELEGRAM_WEBHOOK_SECRET,
    )
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsedUpdate = telegramUpdateSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsedUpdate.success) {
    return NextResponse.json({ error: "Invalid Telegram update" }, { status: 400 });
  }

  const { message } = parsedUpdate.data;

  if (!message?.from) {
    return NextResponse.json({ ok: true });
  }

  const admin = createAdminClient();
  const { data: telegramUser, error: telegramUserError } = await admin
    .from("telegram_users")
    .select("id, user_id, telegram_chat_id, is_allowed")
    .eq("telegram_user_id", message.from.id)
    .maybeSingle();

  if (telegramUserError) {
    console.error("Telegram allowlist query failed", telegramUserError);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  if (!telegramUser?.is_allowed) {
    return telegramReply(
      message.chat.id,
      "Telegram ID ini belum diizinkan untuk mencatat pengeluaran.",
    );
  }

  if (
    telegramUser.telegram_chat_id &&
    Number(telegramUser.telegram_chat_id) !== message.chat.id
  ) {
    return telegramReply(
      message.chat.id,
      "Chat ini tidak diizinkan untuk mencatat pengeluaran.",
    );
  }

  if (!telegramUser.telegram_chat_id) {
    const { error } = await admin
      .from("telegram_users")
      .update({
        telegram_chat_id: message.chat.id,
        username: message.from.username ?? null,
      })
      .eq("id", telegramUser.id);

    if (error) {
      console.error("Telegram chat binding failed", error);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }
  }

  const text = message.text?.trim();
  const transactionDate = formatJakartaDate(new Date(message.date * 1_000));

  if (message.photo?.length) {
    return telegramReply(
      message.chat.id,
      await processTelegramReceipt({
        admin,
        chatId: message.chat.id,
        messageId: message.message_id,
        photos: message.photo,
        transactionDate,
        userId: telegramUser.user_id,
      }),
    );
  }

  if (!text || text === "/start" || text === "/help") {
    return telegramReply(message.chat.id, helpMessage());
  }

  if (!/^\/expense(?:@\w+)?(?:\s|$)/i.test(text)) {
    const parsedNaturalLanguage = parseNaturalLanguageExpenses(text);

    if (!parsedNaturalLanguage.success) {
      return telegramReply(message.chat.id, parsedNaturalLanguage.error);
    }

    const categorySlugs = [
      ...new Set(parsedNaturalLanguage.items.map((item) => item.categorySlug)),
    ];
    const { data: categories, error: categoryError } = await admin
      .from("categories")
      .select("id, name, slug")
      .in("slug", categorySlugs)
      .is("user_id", null);

    if (categoryError) {
      console.error("Telegram NLP category query failed", categoryError);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    const categoriesBySlug = new Map(
      (categories ?? []).map((category) => [category.slug, category]),
    );
    const missingCategory = categorySlugs.find(
      (slug) => !categoriesBySlug.has(slug),
    );

    if (missingCategory) {
      console.error(`Missing seeded category: ${missingCategory}`);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    const rows = parsedNaturalLanguage.items.map((item, index) => {
      const category = categoriesBySlug.get(item.categorySlug)!;

      return {
        user_id: telegramUser.user_id,
        amount: item.amount,
        currency: "IDR",
        category_id: category.id,
        description: item.description,
        source: "telegram_nlp",
        status: "needs_review",
        transaction_date: transactionDate,
        raw_text: parsedNaturalLanguage.rawText,
        external_id: `telegram:${message.chat.id}:${message.message_id}:nlp:${index}`,
        parser_confidence: item.parserConfidence,
        parsed_items: [item],
        original_input_type: "telegram_text",
      };
    });

    const { error: expenseError } = await admin.from("expenses").insert(rows);

    if (expenseError?.code === "23505") {
      return telegramReply(message.chat.id, "Pesan ini sudah pernah diproses.");
    }

    if (expenseError) {
      console.error("Telegram NLP expense insert failed", expenseError);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    const summaries = parsedNaturalLanguage.items.map((item) => {
      const category = categoriesBySlug.get(item.categorySlug);

      return `- ${item.description}: Rp${item.amount.toLocaleString("id-ID")} (${category?.name})`;
    });

    return telegramReply(
      message.chat.id,
      [
        "Masuk ke antrean review:",
        ...summaries,
        "",
        "Buka dashboard untuk konfirmasi atau abaikan.",
      ].join("\n"),
    );
  }

  const parsedCommand = parseTelegramExpenseCommand(text);

  if (!parsedCommand.success) {
    return telegramReply(message.chat.id, parsedCommand.error);
  }

  const { data: category, error: categoryError } = await admin
    .from("categories")
    .select("id, name")
    .eq("slug", parsedCommand.data.categorySlug)
    .is("user_id", null)
    .single();

  if (categoryError) {
    console.error("Telegram category query failed", categoryError);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  const externalId = `telegram:${message.chat.id}:${message.message_id}`;
  const { data: expense, error: expenseError } = await admin
    .from("expenses")
    .insert({
      user_id: telegramUser.user_id,
      amount: parsedCommand.data.amount,
      currency: "IDR",
      category_id: category.id,
      description: parsedCommand.data.description,
      source: "telegram_command",
      status: "confirmed",
      transaction_date: transactionDate,
      raw_text: parsedCommand.data.rawText,
      external_id: externalId,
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
    return telegramReply(message.chat.id, "Command ini sudah pernah diproses.");
  }

  if (expenseError || !expense) {
    console.error("Telegram expense insert failed", expenseError);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  return telegramReply(
    message.chat.id,
    `Tercatat: ${parsedCommand.data.description} - Rp${parsedCommand.data.amount.toLocaleString("id-ID")} (${category.name}).`,
  );
}
