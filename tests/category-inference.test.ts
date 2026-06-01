import { describe, expect, it } from "vitest";
import { inferCategory } from "@/lib/parsers/category-inference";

describe("inferCategory", () => {
  it.each([
    ["ayam geprek", "food-beverage"],
    ["kopi susu", "food-beverage"],
    ["parkir kantor", "transport"],
    ["paket data", "bills"],
    ["spotify premium", "subscription"],
    ["vitamin", "health"],
    ["buku kuliah", "education"],
    ["tiket konser", "entertainment"],
    ["tf ke ibu", "transfer"],
    ["biaya tidak jelas", "other"],
  ])("maps %s to %s", (input, expected) => {
    expect(inferCategory(input).slug).toBe(expected);
  });
});
