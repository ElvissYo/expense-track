import { beforeEach, describe, expect, it, vi } from "vitest";
import { callAIParser } from "@/lib/ai/aiClient";
import {
  parseExpenseWithAI,
  parseExpenseWithRuleBasedFallback,
} from "@/lib/ai/parseExpenseWithAI";

vi.mock("@/lib/ai/aiClient", () => ({
  callAIParser: vi.fn(),
}));

const mockedCallAIParser = vi.mocked(callAIParser);

describe("parseExpenseWithAI", () => {
  beforeEach(() => {
    mockedCallAIParser.mockReset();
  });

  it("validates multiple expenses returned by the LLM", async () => {
    mockedCallAIParser.mockResolvedValue(
      JSON.stringify([
        {
          description: "Ayam",
          amount: 20_000,
          category: "Food & Beverage",
          merchant: null,
          transaction_date: null,
          confidence: 0.9,
        },
        {
          description: "Cabe",
          amount: 5_000,
          category: "Food & Beverage",
          merchant: null,
          transaction_date: null,
          confidence: 0.85,
        },
      ]),
    );

    await expect(parseExpenseWithAI("ayam 20k sama cabe 5k")).resolves.toEqual([
      {
        description: "Ayam",
        amount: 20_000,
        category: "Food & Beverage",
        merchant: null,
        transaction_date: null,
        confidence: 0.9,
      },
      {
        description: "Cabe",
        amount: 5_000,
        category: "Food & Beverage",
        merchant: null,
        transaction_date: null,
        confidence: 0.85,
      },
    ]);
    expect(mockedCallAIParser).toHaveBeenCalledWith(
      expect.stringContaining("ayam 20k sama cabe 5k"),
    );
  });

  it("rejects model output that does not match the strict expense schema", async () => {
    mockedCallAIParser.mockResolvedValue(
      JSON.stringify([
        {
          description: "Ayam",
          amount: 20_000,
          category: "Food",
          merchant: null,
          transaction_date: null,
          confidence: 0.9,
        },
      ]),
    );

    await expect(parseExpenseWithAI("ayam 20k")).rejects.toThrow();
  });
});

describe("parseExpenseWithRuleBasedFallback", () => {
  it("keeps deterministic parsing available only as fallback", () => {
    expect(parseExpenseWithRuleBasedFallback("gojek 18 ribu")).toMatchObject([
      {
        amount: 18_000,
        category: "Transport",
        confidence: expect.any(Number),
        description: "Gojek",
        merchant: "Gojek",
        transaction_date: null,
      },
    ]);
  });
});
