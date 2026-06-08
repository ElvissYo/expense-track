import { SLANG_REPLACEMENTS } from "@/lib/nlp/lexicons/slangLexicon";
import { TYPO_REPLACEMENTS } from "@/lib/nlp/lexicons/typoPatterns";

export function normalizeText(input: string) {
  let normalized = input
    .toLowerCase()
    .replace(/\u00a0/g, " ")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\brp\.\s*/g, "rp ")
    .replace(/\brp(?=\d)/g, "rp ")
    .replace(/\s+/g, " ")
    .trim();

  for (const { from, to } of [...SLANG_REPLACEMENTS, ...TYPO_REPLACEMENTS]) {
    normalized = normalized.replace(from, to);
  }

  return normalized.replace(/\s+/g, " ").trim();
}
