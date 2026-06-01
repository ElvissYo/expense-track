import "server-only";

type OcrSpaceResponse = {
  ErrorMessage?: string | string[];
  IsErroredOnProcessing?: boolean;
  ParsedResults?: Array<{
    ErrorMessage?: string;
    ParsedText?: string;
  }>;
};

function getErrorMessage(payload: OcrSpaceResponse) {
  const error = payload.ErrorMessage;

  if (Array.isArray(error)) {
    return error.join(" ");
  }

  return error ?? payload.ParsedResults?.[0]?.ErrorMessage;
}

export async function recognizeReceipt(
  file: ArrayBuffer,
  contentType: string,
  extension: string,
) {
  const apiKey = process.env.OCR_SPACE_API_KEY;

  if (!apiKey) {
    throw new Error("OCR_SPACE_API_KEY is not configured.");
  }

  const formData = new FormData();
  formData.append("file", new Blob([file], { type: contentType }), `receipt.${extension}`);
  formData.append("language", "auto");
  formData.append("isOverlayRequired", "false");
  formData.append("detectOrientation", "true");
  formData.append("scale", "true");
  formData.append("isTable", "true");
  formData.append("OCREngine", "2");

  const response = await fetch("https://api.ocr.space/parse/image", {
    method: "POST",
    headers: { apikey: apiKey },
    body: formData,
    signal: AbortSignal.timeout(45_000),
  });

  if (!response.ok) {
    throw new Error(`OCR.space request failed with status ${response.status}.`);
  }

  const payload = (await response.json()) as OcrSpaceResponse;
  const text = payload.ParsedResults?.map((result) => result.ParsedText ?? "")
    .join("\n")
    .trim();

  if (payload.IsErroredOnProcessing || !text) {
    throw new Error(getErrorMessage(payload) ?? "OCR.space returned no text.");
  }

  return text;
}
