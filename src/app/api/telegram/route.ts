import { NextResponse } from "next/server";
import {
  handleTelegramUpdate,
  telegramUpdateSchema,
} from "@/lib/chat/adapters/telegram";
import { secretsMatch } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";
import { telegramWebhookReply } from "@/lib/telegram/send-message";

export const maxDuration = 60;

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

  try {
    const result = await handleTelegramUpdate({
      admin: createAdminClient(),
      update: parsedUpdate.data,
    });

    if (result.kind === "acknowledge") {
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json(telegramWebhookReply(result.chatId, result.text));
  } catch (error) {
    console.error("Telegram webhook processing failed", error);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }
}
