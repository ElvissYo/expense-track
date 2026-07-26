import { BellRing } from "lucide-react";

export function BudgetAlertPreview({ insights }: { insights: string[] }) {
  return (
    <div className="rounded-2xl border border-orange-200 bg-orange-50 p-4">
      <div className="flex items-center gap-2 text-orange-800">
        <BellRing size={17} />
        <h4 className="text-sm font-bold">Budget alerts preview</h4>
      </div>
      {insights.length > 0 ? (
        <ul className="mt-3 space-y-2 text-xs text-orange-900">
          {insights.map((insight) => (
            <li key={insight}>{insight}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-orange-800">
          Active budgets are still on track. Telegram alerts are sent when the
          threshold is reached or the budget is exceeded.
        </p>
      )}
    </div>
  );
}
