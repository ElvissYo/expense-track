import { describe, expect, it } from "vitest";
import { parsePendingActionReply } from "@/lib/ai/pending-action-replies";

describe("parsePendingActionReply", () => {
  it.each(["iya", "yes", "betul", "confirm", "lanjut"])(
    "accepts %s as confirmation",
    (reply) => {
      expect(parsePendingActionReply(reply)).toBe("confirm");
    },
  );

  it.each(["batal", "cancel", "jangan"])("accepts %s as cancellation", (reply) => {
    expect(parsePendingActionReply(reply)).toBe("cancel");
  });

  it("ignores unrelated messages", () => {
    expect(parsePendingActionReply("berapa total bulan ini?")).toBeNull();
  });
});
