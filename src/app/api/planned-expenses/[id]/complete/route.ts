import { NextResponse } from "next/server";
import { getAuthenticatedContext } from "@/lib/auth";
import {
  normalizePlannedExpense,
  plannedExpenseSelect,
} from "@/lib/budget/normalizers";
import { buildActualExpenseFromPlan } from "@/lib/budget/planned-expenses";
import { idSchema } from "@/lib/budget/validations";
import { expenseSelect, normalizeExpense } from "@/lib/expenses";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(_request: Request, context: RouteContext) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const id = idSchema.parse((await context.params).id);
    const { data: planned, error: plannedError } = await supabase
      .from("planned_expenses")
      .select(plannedExpenseSelect)
      .eq("id", id)
      .eq("user_id", userId)
      .eq("status", "planned")
      .maybeSingle();

    if (plannedError) {
      throw plannedError;
    }

    if (!planned) {
      return NextResponse.json(
        { error: "Rencana tidak ditemukan atau sudah diproses." },
        { status: 404 },
      );
    }

    const normalizedPlan = normalizePlannedExpense(planned);
    const { data: expense, error: expenseError } = await supabase
      .from("expenses")
      .insert({
        ...buildActualExpenseFromPlan(normalizedPlan),
        user_id: userId,
      })
      .select(expenseSelect)
      .single();

    if (expenseError || !expense) {
      console.error("Planned expense conversion insert failed", expenseError);
      return NextResponse.json(
        { error: "Actual expense gagal dibuat." },
        { status: 500 },
      );
    }

    const { data: updatedPlan, error: updateError } = await supabase
      .from("planned_expenses")
      .update({
        linked_expense_id: expense.id,
        status: "completed",
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select(plannedExpenseSelect)
      .single();

    if (updateError || !updatedPlan) {
      await supabase
        .from("expenses")
        .delete()
        .eq("id", expense.id)
        .eq("user_id", userId);
      console.error("Planned expense conversion update failed", updateError);
      return NextResponse.json(
        { error: "Rencana gagal ditandai selesai." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      expense: normalizeExpense(expense),
      planned_expense: normalizePlannedExpense(updatedPlan),
    });
  } catch {
    return NextResponse.json(
      { error: "Rencana pengeluaran ID tidak valid." },
      { status: 400 },
    );
  }
}
