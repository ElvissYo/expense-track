import { describe, expect, it } from "vitest";
import { parseTelegramExpenseCommand } from "@/lib/parsers/telegram-command";

describe("parseTelegramExpenseCommand", () => {
  it("parses a supported expense command", () => {
    expect(parseTelegramExpenseCommand("/expense 25000 food nasi padang")).toEqual(
      {
        success: true,
        data: {
          amount: 25_000,
          categorySlug: "food-beverage",
          description: "nasi padang",
          rawText: "/expense 25000 food nasi padang",
        },
      },
    );
  });

  it("supports Telegram bot suffixes and abbreviated amounts", () => {
    expect(
      parseTelegramExpenseCommand(
        "/expense@expense_tracker_bot 25k transport gojek",
      ),
    ).toMatchObject({
      success: true,
      data: {
        amount: 25_000,
        categorySlug: "transport",
        description: "gojek",
      },
    });
  });

  it("rejects unsupported categories", () => {
    expect(parseTelegramExpenseCommand("/expense 25000 unknown test")).toMatchObject(
      { success: false },
    );
  });
});
