import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAuthenticatedContext } from "@/lib/auth";
import {
  normalizePlannedExpense,
  plannedExpenseSelect,
} from "@/lib/budget/normalizers";
import {
  idSchema,
  plannedExpenseUpdateSchema,
} from "@/lib/budget/validations";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const id = idSchema.parse((await context.params).id);
    const input = plannedExpenseUpdateSchema.parse({
      ...(await request.json()),
      id,
    });
    const { data, error } = await supabase
      .from("planned_expenses")
      .update({
        category_id: input.category_id ?? null,
        month: Number(input.planned_date.slice(5, 7)),
        notes: input.notes ?? null,
        planned_amount: input.planned_amount,
        planned_date: input.planned_date,
        status: input.status,
        title: input.title,
        year: Number(input.planned_date.slice(0, 4)),
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select(plannedExpenseSelect)
      .maybeSingle();

    if (error) {
      console.error("Planned expense update failed", error);
      return NextResponse.json(
        { error: "Rencana pengeluaran gagal diperbarui." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Rencana pengeluaran tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      planned_expense: normalizePlannedExpense(data),
    });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Data rencana pengeluaran tidak valid." },
        { status: 400 },
      );
    }

    return NextResponse.json({ error: "Request tidak valid." }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const id = idSchema.parse((await context.params).id);
    const { data, error } = await supabase
      .from("planned_expenses")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Planned expense delete failed", error);
      return NextResponse.json(
        { error: "Rencana pengeluaran gagal dihapus." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Rencana pengeluaran tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json(
      { error: "Rencana pengeluaran ID tidak valid." },
      { status: 400 },
    );
  }
}
