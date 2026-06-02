export type BudgetLevel = "safe" | "warning" | "danger" | "over_budget";

export function calculateBudgetProgress({
  alertThreshold = 0.8,
  limitAmount,
  spentAmount,
}: {
  alertThreshold?: number;
  limitAmount: number;
  spentAmount: number;
}) {
  const usedRatio = limitAmount > 0 ? spentAmount / limitAmount : 0;
  const usedPercentage = Number((usedRatio * 100).toFixed(2));
  const remainingAmount = limitAmount - spentAmount;
  let level: BudgetLevel = "safe";

  if (usedRatio > 1) {
    level = "over_budget";
  } else if (usedRatio > 0.9) {
    level = "danger";
  } else if (usedRatio >= 0.7 || usedRatio >= alertThreshold) {
    level = "warning";
  }

  return {
    level,
    remainingAmount,
    spentAmount,
    usedPercentage,
    usedRatio,
  };
}
