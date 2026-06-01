import "server-only";
import type { TelegramPhotoSize } from "@/types/telegram";

export const MAX_OCR_SPACE_FILE_SIZE = 1_000_000;

type TelegramFileResponse = {
  ok: boolean;
  result?: {
    file_path?: string;
  };
};

export type DownloadedTelegramFile = {
  arrayBuffer: ArrayBuffer;
  contentType: string;
  extension: string;
};

function requireBotToken() {
  const token = process.env.TELEGRAM_BOT_TOKEN;

  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured.");
  }

  return token;
}

export function selectOcrPhoto(photos: TelegramPhotoSize[]) {
  return photos
    .filter(
      (photo) =>
        photo.file_size === undefined ||
        photo.file_size <= MAX_OCR_SPACE_FILE_SIZE,
    )
    .sort((a, b) => b.width * b.height - a.width * a.height)[0];
}

export async function downloadTelegramPhoto(
  fileId: string,
): Promise<DownloadedTelegramFile> {
  const token = requireBotToken();
  const fileResponse = await fetch(
    `https://api.telegram.org/bot${token}/getFile?file_id=${encodeURIComponent(fileId)}`,
    { signal: AbortSignal.timeout(15_000) },
  );

  if (!fileResponse.ok) {
    throw new Error("Telegram getFile request failed.");
  }

  const filePayload = (await fileResponse.json()) as TelegramFileResponse;
  const filePath = filePayload.result?.file_path;

  if (!filePayload.ok || !filePath) {
    throw new Error("Telegram did not return a receipt file path.");
  }

  const downloadResponse = await fetch(
    `https://api.telegram.org/file/bot${token}/${filePath}`,
    { signal: AbortSignal.timeout(20_000) },
  );

  if (!downloadResponse.ok) {
    throw new Error("Telegram receipt download failed.");
  }

  const arrayBuffer = await downloadResponse.arrayBuffer();

  if (arrayBuffer.byteLength > MAX_OCR_SPACE_FILE_SIZE) {
    throw new Error("Receipt photo exceeds the OCR free-tier 1 MB limit.");
  }

  const extensionMatch = filePath.match(/\.([a-z0-9]{2,5})$/i);

  return {
    arrayBuffer,
    contentType: downloadResponse.headers.get("content-type") ?? "image/jpeg",
    extension: extensionMatch?.[1]?.toLowerCase() ?? "jpg",
  };
}
