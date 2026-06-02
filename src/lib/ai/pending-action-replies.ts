export function parsePendingActionReply(text: string) {
  const normalized = text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

  if (/^(iya|ya|yes|y|betul|benar|confirm|konfirmasi|oke|ok|lanjut)$/.test(normalized)) {
    return "confirm" as const;
  }

  if (/^(batal|batalkan|cancel|jangan|tidak|nggak|ga|gak|no|n)$/.test(normalized)) {
    return "cancel" as const;
  }

  return null;
}
