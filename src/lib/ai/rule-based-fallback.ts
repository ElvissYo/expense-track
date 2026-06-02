import { type ResolvedDateRange } from "@/lib/ai/date-resolver";
import {
  type AiActionType,
  type AssistantDecision,
  type ExpenseSearchFilters,
} from "@/lib/ai/schemas";
import { normalizeAmount } from "@/lib/parsers/amount-normalizer";
import { inferCategory } from "@/lib/parsers/category-inference";
import { parseNaturalLanguageExpenses } from "@/lib/parsers/natural-language";

const amountPattern = String.raw`(?:rp\.?\s*)?[\d.,]+\s*(?:k|rb|ribu|jt|juta)?`;

const categoryAliases: Array<{ slug: string; words: string[] }> = [
  { slug: "food-beverage", words: ["food", "makan", "makanan", "minum", "minuman"] },
  { slug: "transport", words: ["transport", "transportasi"] },
  { slug: "shopping", words: ["shopping", "belanja"] },
  { slug: "bills", words: ["bills", "tagihan"] },
  { slug: "subscription", words: ["subscription", "langganan"] },
  { slug: "health", words: ["health", "kesehatan"] },
  { slug: "education", words: ["education", "edukasi"] },
  { slug: "entertainment", words: ["entertainment", "hiburan"] },
  { slug: "transfer", words: ["transfer"] },
  { slug: "other", words: ["other", "lainnya", "lain lain"] },
];

function emptySearchFilters(
  overrides: Partial<ExpenseSearchFilters> = {},
): ExpenseSearchFilters {
  return {
    amount: null,
    category_slug: null,
    date_from: null,
    date_to: null,
    merchant: null,
    query: null,
    source: null,
    status: null,
    ...overrides,
  };
}

function baseDecision(
  actionType: AiActionType,
  overrides: Partial<AssistantDecision> = {},
): AssistantDecision {
  return {
    action_type: actionType,
    budget: null,
    clarification_question: null,
    confidence: 0.85,
    expense_items: [],
    requires_confirmation: false,
    response_message: null,
    search_filters: null,
    update_fields: null,
    ...overrides,
  };
}

function clarificationDecision(question: string) {
  return baseDecision("ask_clarification", {
    clarification_question: question,
    confidence: 1,
  });
}

function stripDatePhrases(text: string) {
  return text
    .replace(/\b(?:hari ini|kemarin|minggu ini|minggu lalu|bulan ini|bulan lalu)\b/gi, " ")
    .replace(
      /\b(?:tanggal\s+)?\d{1,2}\s+(?:jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|agu(?:stus)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)(?:\s+\d{4})?\b/gi,
      " ",
    )
    .replace(/\b\d{4}-\d{2}-\d{2}\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function cleanExpenseQuery(text: string) {
  return stripDatePhrases(text)
    .replace(
      /\b(?:hapus|delete|konfirmasi|confirm|abaikan|ignore|transaksi|pengeluaran|tolong|dong)\b/gi,
      " ",
    )
    .replace(/[?!.,]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function categorySlugFromText(text: string) {
  const normalized = ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()} `;
  const alias = categoryAliases.find(({ words }) =>
    words.some((word) => normalized.includes(` ${word} `)),
  );

  if (alias) {
    return alias.slug;
  }

  const inferred = inferCategory(text);
  return inferred.slug === "other" ? null : inferred.slug;
}

function searchDateFilters(resolvedDate: ResolvedDateRange) {
  return resolvedDate.kind === "resolved"
    ? {
        date_from: resolvedDate.dateFrom,
        date_to: resolvedDate.dateTo,
      }
    : {};
}

function singleTransactionDate(resolvedDate: ResolvedDateRange) {
  return resolvedDate.kind === "resolved" &&
    resolvedDate.dateFrom === resolvedDate.dateTo
    ? resolvedDate.dateFrom
    : null;
}

function buildBudgetDecision({
  actionType,
  categoryText,
  limitAmount = null,
}: {
  actionType: "budget_query" | "create_or_update_budget" | "delete_budget";
  categoryText: string;
  limitAmount?: number | null;
}) {
  const categorySlug = categorySlugFromText(categoryText);

  if (!categorySlug) {
    return clarificationDecision(
      "Kategori budget belum jelas. Contoh: buat budget makan bulan ini 1,5 juta.",
    );
  }

  return baseDecision(actionType, {
    budget: {
      alert_threshold: 0.8,
      category_slug: categorySlug,
      currency: "IDR",
      limit_amount: limitAmount,
      month: null,
    },
  });
}

export function classifyWithRuleBasedFallback(
  messageText: string,
  resolvedDate: ResolvedDateRange,
): AssistantDecision {
  const strippedText = stripDatePhrases(messageText);
  const normalized = strippedText.toLowerCase().replace(/\s+/g, " ").trim();
  const updateMatch = strippedText.match(
    new RegExp(
      `^(.+?)\\s+harusnya\\s+(${amountPattern})\\s+bukan\\s+(${amountPattern})\\s*[?.!]*$`,
      "i",
    ),
  );

  if (updateMatch) {
    const [, rawQuery, rawNewAmount, rawOldAmount] = updateMatch;
    const newAmount = normalizeAmount(rawNewAmount);
    const oldAmount = normalizeAmount(rawOldAmount);
    const query = cleanExpenseQuery(rawQuery);

    if (newAmount && oldAmount && query) {
      return baseDecision("update_expense", {
        requires_confirmation: true,
        search_filters: emptySearchFilters({
          amount: oldAmount,
          query,
          ...searchDateFilters(resolvedDate),
        }),
        update_fields: {
          amount: newAmount,
          category_slug: null,
          description: null,
          merchant: null,
          status: null,
          transaction_date: null,
        },
      });
    }
  }

  const budgetMutationMatch = strippedText.match(
    new RegExp(
      `^(?:buat|bikin|set|atur|ubah)\\s+budget\\s+(.+?)\\s+(${amountPattern})\\s*[?.!]*$`,
      "i",
    ),
  );

  if (budgetMutationMatch) {
    const [, categoryText, rawAmount] = budgetMutationMatch;
    const limitAmount = normalizeAmount(rawAmount);

    if (limitAmount) {
      return buildBudgetDecision({
        actionType: "create_or_update_budget",
        categoryText,
        limitAmount,
      });
    }
  }

  const budgetDeleteMatch = strippedText.match(
    /^(?:hapus|delete)\s+budget\s+(.+?)\s*[?.!]*$/i,
  );

  if (budgetDeleteMatch) {
    return buildBudgetDecision({
      actionType: "delete_budget",
      categoryText: budgetDeleteMatch[1],
    });
  }

  const budgetQueryMatch = strippedText.match(
    /^budget\s+(.+?)\s+(?:sisa|tersisa|berapa)(?:\s+berapa)?\s*[?.!]*$/i,
  );

  if (budgetQueryMatch) {
    return buildBudgetDecision({
      actionType: "budget_query",
      categoryText: budgetQueryMatch[1],
    });
  }

  if (/^(?:hapus|delete)\b/i.test(normalized)) {
    const query = cleanExpenseQuery(strippedText);

    return query
      ? baseDecision("delete_expense", {
          requires_confirmation: true,
          search_filters: emptySearchFilters({
            query,
            ...searchDateFilters(resolvedDate),
          }),
        })
      : clarificationDecision(
          "Transaksi yang ingin dihapus belum jelas. Sebutkan merchant atau nominalnya.",
        );
  }

  if (/^(?:konfirmasi|confirm)\b/i.test(normalized)) {
    const query = cleanExpenseQuery(strippedText);

    return query
      ? baseDecision("confirm_expense", {
          requires_confirmation: true,
          search_filters: emptySearchFilters({
            query,
            status: "needs_review",
            ...searchDateFilters(resolvedDate),
          }),
        })
      : clarificationDecision(
          "Transaksi yang ingin dikonfirmasi belum jelas. Sebutkan merchant atau nominalnya.",
        );
  }

  if (/^(?:abaikan|ignore)\b/i.test(normalized)) {
    const query = cleanExpenseQuery(strippedText);

    return query
      ? baseDecision("ignore_expense", {
          requires_confirmation: true,
          search_filters: emptySearchFilters({
            query,
            ...searchDateFilters(resolvedDate),
          }),
        })
      : clarificationDecision(
          "Transaksi yang ingin diabaikan belum jelas. Sebutkan merchant atau nominalnya.",
        );
  }

  if (
    /\b(?:transaksi|pengeluaran)\b/i.test(normalized) &&
    /\b(?:apa aja|apa saja|daftar|lihat|tampilkan)\b/i.test(normalized)
  ) {
    return baseDecision("list_expenses", {
      search_filters: emptySearchFilters(searchDateFilters(resolvedDate)),
    });
  }

  if (/\b(?:berapa|total)\b/i.test(normalized)) {
    return baseDecision("analytics_query", {
      search_filters: emptySearchFilters({
        category_slug: categorySlugFromText(normalized),
        ...searchDateFilters(resolvedDate),
      }),
    });
  }

  const parsed = parseNaturalLanguageExpenses(strippedText);

  if (!parsed.success) {
    return clarificationDecision(
      "Saya belum memahami permintaannya. Contoh: ayam 20k sama cabe 5k.",
    );
  }

  return baseDecision(
    parsed.items.length > 1 ? "create_expense_many" : "create_expense",
    {
      confidence: Math.min(...parsed.items.map((item) => item.parserConfidence)),
      expense_items: parsed.items.map((item) => ({
        amount: item.amount,
        category_slug: item.categorySlug,
        description: item.description,
        merchant: item.description,
        transaction_date: singleTransactionDate(resolvedDate),
      })),
    },
  );
}
