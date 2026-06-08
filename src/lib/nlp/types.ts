import { z } from "zod";

export const EXPENSE_CATEGORY_NAMES = [
  "Food & Beverage",
  "Transport",
  "Shopping",
  "Bills",
  "Subscription",
  "Health",
  "Education",
  "Entertainment",
  "Transfer",
  "Other",
] as const;

export type ExpenseCategoryName = (typeof EXPENSE_CATEGORY_NAMES)[number];

export const expenseCategoryNameSchema = z.enum(EXPENSE_CATEGORY_NAMES);

export type NormalizedAmount = {
  amount: number;
  confidence: number;
  isAmbiguous: boolean;
  multiplier: number;
  normalized: string;
  raw: string;
  suffix: string | null;
};

export type TokenType =
  | "word"
  | "amount"
  | "connector"
  | "time"
  | "merchant"
  | "category_keyword"
  | "punctuation";

export type Token = {
  amount: NormalizedAmount | null;
  end: number;
  index: number;
  normalized: string;
  raw: string;
  start: number;
  type: TokenType;
};

export type DateMatch = {
  date: string | null;
  kind:
    | "today"
    | "past_relative"
    | "future_relative"
    | "day_of_month"
    | "numeric_date"
    | "month_relative"
    | "month_date"
    | "weekday";
  confidence: number;
  raw: string;
};

export type DateExtractionResult = {
  matches: DateMatch[];
  transactionDate: string | null;
  warnings: string[];
};

export type MerchantMatch = {
  aliases: string[];
  category: ExpenseCategoryName | null;
  confidence: number;
  end: number;
  isFuzzy: boolean;
  matchedText: string;
  name: string;
  removableFromDescription: boolean;
  similarity: number;
  start: number;
};

export type CategoryMatch = {
  category: ExpenseCategoryName;
  isFuzzy: boolean;
  keyword: string;
  similarity: number;
  weight: number;
};

export type CategoryInferenceResult = {
  category: ExpenseCategoryName;
  confidence: number;
  matches: CategoryMatch[];
  scores: Record<ExpenseCategoryName, number>;
  slug: string;
};

export type ExpenseSegment = {
  amountTokens: Token[];
  end: number;
  reason: string;
  start: number;
  text: string;
};

export type ConfidenceScore = {
  reasons: string[];
  score: number;
  signals: Record<string, number | string | boolean | null>;
};

export const parsedSmartExpenseSchema = z
  .object({
    description: z.string().trim().min(1).max(500),
    amount: z.number().int().positive().max(999_999_999_999),
    category: expenseCategoryNameSchema,
    merchant: z.string().trim().min(1).max(120).nullable(),
    transaction_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    confidence: z.number().min(0).max(1),
    reasoning: z.string().trim().min(1).max(1000),
  })
  .strict();

export const parsedSmartExpenseArraySchema = z
  .array(parsedSmartExpenseSchema)
  .min(1)
  .max(20);

export type ParsedSmartExpense = z.infer<typeof parsedSmartExpenseSchema>;

export type ParserDebug = {
  category_matches: Array<{
    category: ExpenseCategoryName;
    description: string;
    matches: CategoryMatch[];
  }>;
  category_scores: Array<{
    description: string;
    scores: Record<ExpenseCategoryName, number>;
  }>;
  confidence_breakdown: Array<{
    description: string;
    signals: Record<string, number | string | boolean | null>;
  }>;
  confidence_reasons: Array<{
    description: string;
    reasons: string[];
    score: number;
  }>;
  detected_amounts: Array<{
    amount: number;
    confidence: number;
    is_ambiguous: boolean;
    raw: string;
    token_index: number;
  }>;
  detected_merchants: Array<{
    confidence: number;
    is_fuzzy: boolean;
    matched_text: string;
    name: string;
    similarity: number;
  }>;
  date_candidates: DateMatch[];
  normalized_text: string;
  original_text: string;
  segments: Array<{
    amount_count: number;
    reason: string;
    text: string;
  }>;
  tokens: Array<{
    amount: number | null;
    end: number;
    raw: string;
    start: number;
    type: TokenType;
  }>;
  warnings: string[];
};

export type SmartExpenseParseSuccess = {
  averageConfidence: number;
  debug: ParserDebug;
  expenses: ParsedSmartExpense[];
  normalizedText: string;
  rawText: string;
  success: true;
};

export type SmartExpenseParseFailure = {
  averageConfidence: 0;
  debug: ParserDebug;
  error: string;
  expenses: [];
  normalizedText: string;
  rawText: string;
  success: false;
};

export type SmartExpenseParseResult =
  | SmartExpenseParseSuccess
  | SmartExpenseParseFailure;

export type SmartExpenseParserOptions = {
  referenceDate?: Date;
};
