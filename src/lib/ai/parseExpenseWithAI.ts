import { z } from "zod";
import { callAIParser } from "@/lib/ai/aiClient";
import { smartExpenseParser } from "@/lib/nlp/smartExpenseParser";

export const expenseCategoryOptions = [
  { name: "Food & Beverage", slug: "food-beverage" },
  { name: "Transport", slug: "transport" },
  { name: "Shopping", slug: "shopping" },
  { name: "Bills", slug: "bills" },
  { name: "Subscription", slug: "subscription" },
  { name: "Health", slug: "health" },
  { name: "Education", slug: "education" },
  { name: "Entertainment", slug: "entertainment" },
  { name: "Transfer", slug: "transfer" },
  { name: "Other", slug: "other" },
] as const;

const categoryNames = expenseCategoryOptions.map((category) => category.name);
const categoryNameSchema = z.enum([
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
]);

export const parsedExpenseSchema = z
  .object({
    description: z.string().trim().min(1).max(500),
    amount: z.number().int().positive().max(999_999_999_999),
    category: categoryNameSchema,
    merchant: z.string().trim().min(1).max(120).nullable(),
    transaction_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .nullable(),
    confidence: z.number().min(0).max(1),
  })
  .strict();

const parsedExpenseArraySchema = z.array(parsedExpenseSchema).min(1).max(20);

export type ParsedExpense = z.infer<typeof parsedExpenseSchema>;

export function categoryNameToSlug(categoryName: string) {
  return (
    expenseCategoryOptions.find((category) => category.name === categoryName)?.slug ??
    "other"
  );
}

export function categorySlugToName(categorySlug: string) {
  return (
    expenseCategoryOptions.find((category) => category.slug === categorySlug)?.name ??
    "Other"
  );
}

function buildExpenseParserPrompt(inputText: string) {
  return [
    "You are an AI parser for messy informal Indonesian Telegram expense messages.",
    "Return JSON only, with no markdown, no explanation, and no wrapper object.",
    "The output must be a JSON array. If there is no expense, return an empty array.",
    "Each array item must have exactly these fields:",
    "- description: short item/service name in Indonesian, title case when natural",
    "- amount: integer amount in IDR",
    "- category: one of " + categoryNames.join(", "),
    "- merchant: merchant/store/vendor when explicit, otherwise null",
    "- transaction_date: YYYY-MM-DD only when explicit in the text, otherwise null",
    "- confidence: number from 0 to 1",
    "Detect more than one expense in one sentence.",
    "Normalize amounts: 20k, 20rb, 20 ribu, Rp20.000 all become 20000; 1,5jt becomes 1500000.",
    "Infer category from context. Food/drinks/snacks/groceries are Food & Beverage. Gojek/grab/parkir/bensin are Transport.",
    "Do not invent dates, merchants, or expenses not present in the text.",
    "Example input: ayam 20k sama cabe 5k",
    'Example output: [{"description":"Ayam","amount":20000,"category":"Food & Beverage","merchant":null,"transaction_date":null,"confidence":0.9},{"description":"Cabe","amount":5000,"category":"Food & Beverage","merchant":null,"transaction_date":null,"confidence":0.85}]',
    "Input text as JSON string:",
    JSON.stringify(inputText),
  ].join("\n");
}

function parseJsonArray(content: string) {
  const trimmed = content
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("[");
    const end = trimmed.lastIndexOf("]");

    if (start === -1 || end === -1 || end <= start) {
      throw new Error("AI parser response was not a JSON array.");
    }

    return JSON.parse(trimmed.slice(start, end + 1));
  }
}

export async function parseExpenseWithAI(
  inputText: string,
): Promise<ParsedExpense[]> {
  const prompt = buildExpenseParserPrompt(inputText.trim());
  const content = await callAIParser(prompt);
  const parsed = parseJsonArray(content);

  return parsedExpenseArraySchema.parse(parsed);
}

export function parseExpenseWithRuleBasedFallback(
  inputText: string,
): ParsedExpense[] {
  const parsed = smartExpenseParser(inputText);

  if (!parsed.success) {
    throw new Error(parsed.error);
  }

  return parsed.expenses.map((item) => ({
    amount: item.amount,
    category: item.category,
    confidence: item.confidence,
    description: item.description,
    merchant: item.merchant,
    transaction_date: item.transaction_date,
  }));
}
