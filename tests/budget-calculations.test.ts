import { describe, expect, it } from "vitest";
import { calculateBudgetProgress } from "@/lib/budgets/calculations";

describe("calculateBudgetProgress", () => {
  it("calculates remaining monthly budget", () => {
    expect(
      calculateBudgetProgress({
        limitAmount: 1_500_000,
        spentAmount: 820_000,
      }),
    ).toMatchObject({
      level: "safe",
      remainingAmount: 680_000,
      spentAmount: 820_000,
      usedPercentage: 54.67,
    });
  });

  it("marks usage above 90 percent as danger", () => {
    expect(
      calculateBudgetProgress({
        limitAmount: 800_000,
        spentAmount: 752_000,
      }),
    ).toMatchObject({
      level: "danger",
      usedPercentage: 94,
    });
  });

  it("marks usage above the limit as over budget", () => {
    expect(
      calculateBudgetProgress({
        limitAmount: 600_000,
        spentAmount: 630_000,
      }),
    ).toMatchObject({
      level: "over_budget",
      remainingAmount: -30_000,
      usedPercentage: 105,
    });
  });
});
