import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAuthenticatedContext } from "@/lib/auth";
import {
  budgetPlanSelect,
  normalizeBudgetPlan,
} from "@/lib/budget/normalizers";
import {
  budgetPlanInputSchema,
  periodQuerySchema,
} from "@/lib/budget/validations";

function errorResponse(error: unknown) {
  if (error instanceof ZodError) {
    return NextResponse.json(
      { error: "Data budget tidak valid.", fields: error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  return NextResponse.json({ error: "Request tidak valid." }, { status: 400 });
}

export async function GET(request: Request) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const period = periodQuerySchema.parse({
      month: url.searchParams.get("month"),
      year: url.searchParams.get("year"),
    });
    const periodStart = `${period.year}-${String(period.month).padStart(2, "0")}-01`;
    const nextMonth = period.month === 12 ? 1 : period.month + 1;
    const nextMonthYear =
      period.month === 12 ? period.year + 1 : period.year;
    const periodEnd = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-01`;
    const [budgetResult, expenseResult] = await Promise.all([
      supabase
        .from("budget_plans")
        .select(budgetPlanSelect)
        .eq("user_id", userId)
        .eq("month", period.month)
        .eq("year", period.year)
        .order("category_id", { ascending: true, nullsFirst: true }),
      supabase
        .from("expenses")
        .select("amount, category_id, status, transaction_date")
        .eq("user_id", userId)
        .in("status", ["confirmed", "needs_review"])
        .gte("transaction_date", periodStart)
        .lt("transaction_date", periodEnd),
    ]);
    const error = budgetResult.error ?? expenseResult.error;

    if (error) {
      console.error("Budget list failed", error);
      return NextResponse.json(
        { error: "Budget tidak dapat dimuat." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      budget_expenses: expenseResult.data ?? [],
      budgets: (budgetResult.data ?? []).map(normalizeBudgetPlan),
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = budgetPlanInputSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("budget_plans")
      .insert({
        ...input,
        category_id: input.category_id ?? null,
        user_id: userId,
      })
      .select(budgetPlanSelect)
      .single();

    if (error?.code === "23505") {
      return NextResponse.json(
        { error: "Budget untuk kategori dan periode ini sudah ada." },
        { status: 409 },
      );
    }

    if (error) {
      console.error("Budget create failed", error);
      return NextResponse.json(
        { error: "Budget gagal disimpan." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { budget: normalizeBudgetPlan(data) },
      { status: 201 },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
