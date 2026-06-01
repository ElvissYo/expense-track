import { describe, expect, it } from "vitest";
import { formatJakartaDate } from "@/lib/dates";

describe("formatJakartaDate", () => {
  it("uses Jakarta time when the UTC date is still the previous day", () => {
    expect(formatJakartaDate(new Date("2026-05-31T17:30:00.000Z"))).toBe(
      "2026-06-01",
    );
  });
});
