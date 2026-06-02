import { describe, expect, it } from "vitest";
import { classifyTelegramText } from "@/lib/chat/adapters/telegram-routing";

describe("classifyTelegramText", () => {
  it("keeps the legacy expense command compatible", () => {
    expect(classifyTelegramText("/expense 25000 food nasi padang")).toBe(
      "legacy_expense",
    );
  });

  it("routes natural language through the assistant", () => {
    expect(classifyTelegramText("kemarin gojek 18 ribu")).toBe("assistant");
    expect(classifyTelegramText("hapus transaksi kopi kemarin")).toBe("assistant");
  });

  it("routes empty text and Telegram help commands to help", () => {
    expect(classifyTelegramText()).toBe("help");
    expect(classifyTelegramText("/help@expense_tracker_bot")).toBe("help");
  });
});
