export function classifyTelegramText(text?: string) {
  const trimmed = text?.trim();

  if (!trimmed || /^\/(?:start|help)(?:@\w+)?$/i.test(trimmed)) {
    return "help" as const;
  }

  if (/^\/expense(?:@\w+)?(?:\s|$)/i.test(trimmed)) {
    return "legacy_expense" as const;
  }

  return "smart_expense" as const;
}
