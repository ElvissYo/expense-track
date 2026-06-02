import "server-only";
import { z } from "zod";

const telegramSendResponseSchema = z.object({
  ok: z.boolean(),
  description: z.string().optional(),
});

const telegramTextLimit = 4_000;

export function normalizeTelegramText(text: string) {
  const trimmed = text.trim();

  if (trimmed.length <= telegramTextLimit) {
    return trimmed;
  }

  return `${trimmed.slice(0, telegramTextLimit - 4)} ...`;
}

export function telegramWebhookReply(chatId: number, text: string) {
  return {
    method: "sendMessage",
    chat_id: chatId,
    text: normalizeTelegramText(text),
  };
}

export async function sendTelegramMessage({
  chatId,
  text,
}: {
  chatId: number | string;
  text: string;
}) {
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    throw new Error("Telegram bot token is not configured.");
  }

  const response = await fetch(
    `https://api.telegram.org/bot${token}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: normalizeTelegramText(text),
      }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  const payload = telegramSendResponseSchema.safeParse(
    await response.json().catch(() => null),
  );

  if (!response.ok || !payload.success || !payload.data.ok) {
    throw new Error("Telegram sendMessage request failed.");
  }
}
