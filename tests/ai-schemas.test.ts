import { describe, expect, it } from "vitest";
import { assistantDecisionSchema } from "@/lib/ai/schemas";

const emptySearchFilters = {
  amount: null,
  category_slug: null,
  date_from: null,
  date_to: null,
  merchant: null,
  query: null,
  source: null,
  status: null,
};

describe("assistantDecisionSchema", () => {
  it("parses a structured multi-expense action", () => {
    expect(
      assistantDecisionSchema.parse({
        action_type: "create_expense_many",
        budget: null,
        clarification_question: null,
        confidence: 0.94,
        expense_items: [
          {
            amount: 20_000,
            category_slug: "food-beverage",
            description: "Ayam",
            merchant: "Ayam",
            transaction_date: "2026-06-02",
          },
          {
            amount: 5_000,
            category_slug: "food-beverage",
            description: "Cabe",
            merchant: "Cabe",
            transaction_date: "2026-06-02",
          },
        ],
        requires_confirmation: false,
        response_message: null,
        search_filters: null,
        update_fields: null,
      }),
    ).toMatchObject({
      action_type: "create_expense_many",
      expense_items: [{ amount: 20_000 }, { amount: 5_000 }],
    });
  });

  it("parses an update proposal without trusting an expense id from AI", () => {
    expect(
      assistantDecisionSchema.parse({
        action_type: "update_expense",
        budget: null,
        clarification_question: null,
        confidence: 0.91,
        expense_items: [],
        requires_confirmation: true,
        response_message: null,
        search_filters: {
          ...emptySearchFilters,
          amount: 25_000,
          date_from: "2026-06-01",
          date_to: "2026-06-01",
          query: "nasi padang",
        },
        update_fields: {
          amount: 28_000,
          category_slug: null,
          description: null,
          merchant: null,
          status: null,
          transaction_date: null,
        },
      }),
    ).toMatchObject({
      action_type: "update_expense",
      search_filters: { query: "nasi padang" },
      update_fields: { amount: 28_000 },
    });
  });

  it("rejects unknown fields from a model response", () => {
    expect(() =>
      assistantDecisionSchema.parse({
        action_type: "no_action",
        budget: null,
        clarification_question: null,
        confidence: 1,
        expense_items: [],
        invented_total: 99_000,
        requires_confirmation: false,
        response_message: "Tidak ada tindakan.",
        search_filters: null,
        update_fields: null,
      }),
    ).toThrow();
  });
});
