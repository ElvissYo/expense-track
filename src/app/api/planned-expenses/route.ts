import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAuthenticatedContext } from "@/lib/auth";
import {
  normalizePlannedExpense,
  plannedExpenseSelect,
} from "@/lib/budget/normalizers";
import {
  periodQuerySchema,
  plannedExpenseInputSchema,
} from "@/lib/budget/validations";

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
    const { data, error } = await supabase
      .from("planned_expenses")
      .select(plannedExpenseSelect)
      .eq("user_id", userId)
      .eq("month", period.month)
      .eq("year", period.year)
      .order("planned_date", { ascending: true });

    if (error) {
      console.error("Planned expense list failed", error);
      return NextResponse.json(
        { error: "Rencana pengeluaran tidak dapat dimuat." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      planned_expenses: (data ?? []).map(normalizePlannedExpense),
    });
  } catch {
    return NextResponse.json({ error: "Periode tidak valid." }, { status: 400 });
  }
}

export async function POST(request: Request) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = plannedExpenseInputSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("planned_expenses")
      .insert({
        ...input,
        category_id: input.category_id ?? null,
        notes: input.notes ?? null,
        user_id: userId,
      })
      .select(plannedExpenseSelect)
      .single();

    if (error) {
      console.error("Planned expense create failed", error);
      return NextResponse.json(
        { error: "Rencana pengeluaran gagal disimpan." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      { planned_expense: normalizePlannedExpense(data) },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        {
          error: "Data rencana pengeluaran tidak valid.",
          fields: error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    return NextResponse.json({ error: "Request tidak valid." }, { status: 400 });
  }
}
