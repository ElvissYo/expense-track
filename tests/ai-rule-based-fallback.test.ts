import { describe, expect, it } from "vitest";
import { resolveIndonesianDateRange } from "@/lib/ai/date-resolver";
import { classifyWithRuleBasedFallback } from "@/lib/ai/rule-based-fallback";

const referenceDate = new Date("2026-06-02T03:00:00.000Z");

function classify(message: string) {
  return classifyWithRuleBasedFallback(
    message,
    resolveIndonesianDateRange(message, referenceDate),
  );
}

describe("classifyWithRuleBasedFallback", () => {
  it("creates multiple review expenses from a simple chat", () => {
    expect(classify("ayam 20k sama cabe 5k")).toMatchObject({
      action_type: "create_expense_many",
      expense_items: [
        {
          amount: 20_000,
          category_slug: "food-beverage",
          description: "Ayam",
        },
        {
          amount: 5_000,
          category_slug: "food-beverage",
          description: "Cabe",
        },
      ],
    });
  });

  it("creates a dated transport expense", () => {
    expect(classify("kemarin gojek 18 ribu")).toMatchObject({
      action_type: "create_expense",
      expense_items: [
        {
          amount: 18_000,
          category_slug: "transport",
          transaction_date: "2026-06-01",
        },
      ],
    });
  });

  it("proposes an expense update using the old amount as a search clue", () => {
    expect(
      classify("kemarin nasi padang harusnya 28000 bukan 25000"),
    ).toMatchObject({
      action_type: "update_expense",
      requires_confirmation: true,
      search_filters: {
        amount: 25_000,
        date_from: "2026-06-01",
        date_to: "2026-06-01",
        query: "nasi padang",
      },
      update_fields: {
        amount: 28_000,
      },
    });
  });

  it("proposes delete with confirmation", () => {
    expect(classify("hapus transaksi kopi kemarin")).toMatchObject({
      action_type: "delete_expense",
      requires_confirmation: true,
      search_filters: {
        date_from: "2026-06-01",
        date_to: "2026-06-01",
        query: "kopi",
      },
    });
  });

  it("lists expenses for a named date", () => {
    expect(classify("transaksi tanggal 12 Mei apa aja?")).toMatchObject({
      action_type: "list_expenses",
      search_filters: {
        date_from: "2026-05-12",
        date_to: "2026-05-12",
      },
    });
  });

  it("queries category analytics for the current month", () => {
    expect(classify("berapa total makan bulan ini?")).toMatchObject({
      action_type: "analytics_query",
      search_filters: {
        category_slug: "food-beverage",
        date_from: "2026-06-01",
        date_to: "2026-06-30",
      },
    });
  });

  it("queries remaining category budget", () => {
    expect(classify("budget makan sisa berapa?")).toMatchObject({
      action_type: "budget_query",
      budget: {
        category_slug: "food-beverage",
      },
    });
  });

  it("creates a monthly category budget", () => {
    expect(classify("buat budget makan bulan ini 1,5 juta")).toMatchObject({
      action_type: "create_or_update_budget",
      budget: {
        category_slug: "food-beverage",
        limit_amount: 1_500_000,
      },
    });
  });

  it("proposes confirmation and ignore actions from chat", () => {
    expect(classify("konfirmasi transaksi kopi kemarin")).toMatchObject({
      action_type: "confirm_expense",
      requires_confirmation: true,
      search_filters: {
        query: "kopi",
        status: "needs_review",
      },
    });
    expect(classify("abaikan transaksi kopi kemarin")).toMatchObject({
      action_type: "ignore_expense",
      requires_confirmation: true,
      search_filters: {
        query: "kopi",
      },
    });
  });
});
