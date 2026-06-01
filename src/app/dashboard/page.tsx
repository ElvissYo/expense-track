import { redirect } from "next/navigation";
import { ExpenseDashboard } from "@/components/dashboard/expense-dashboard";
import { getAuthenticatedContext } from "@/lib/auth";
import { expenseSelect, normalizeExpense } from "@/lib/expenses";
import type { Category } from "@/types/expense";
import type { ImportLog } from "@/types/import-log";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const { supabase, userId, email } = await getAuthenticatedContext();

  if (!userId) {
    redirect("/login");
  }

  const [expenseResult, categoryResult, importLogResult] = await Promise.all([
    supabase
      .from("expenses")
      .select(expenseSelect)
      .eq("user_id", userId)
      .order("transaction_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("categories")
      .select("id, name, slug, color")
      .order("name", { ascending: true }),
    supabase
      .from("import_logs")
      .select("id, source, status, message, created_at")
      .order("created_at", { ascending: false })
      .limit(10),
  ]);

  if (expenseResult.error) {
    console.error("Dashboard expense query failed", expenseResult.error);
  }

  if (categoryResult.error) {
    console.error("Dashboard category query failed", categoryResult.error);
  }

  if (importLogResult.error) {
    console.error("Dashboard import log query failed", importLogResult.error);
  }

  return (
    <ExpenseDashboard
      categories={(categoryResult.data ?? []) as Category[]}
      initialExpenses={(expenseResult.data ?? []).map(normalizeExpense)}
      initialImportLogs={(importLogResult.data ?? []) as ImportLog[]}
      userEmail={email}
    />
  );
}
