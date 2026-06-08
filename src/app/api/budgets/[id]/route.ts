import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAuthenticatedContext } from "@/lib/auth";
import {
  budgetPlanSelect,
  normalizeBudgetPlan,
} from "@/lib/budget/normalizers";
import {
  budgetPlanInputSchema,
  idSchema,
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
    const input = budgetPlanInputSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("budget_plans")
      .update({ ...input, category_id: input.category_id ?? null })
      .eq("id", id)
      .eq("user_id", userId)
      .select(budgetPlanSelect)
      .maybeSingle();

    if (error?.code === "23505") {
      return NextResponse.json(
        { error: "Budget untuk kategori dan periode ini sudah ada." },
        { status: 409 },
      );
    }

    if (error) {
      console.error("Budget update failed", error);
      return NextResponse.json(
        { error: "Budget gagal diperbarui." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Budget tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({ budget: normalizeBudgetPlan(data) });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Data budget tidak valid." },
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
      .from("budget_plans")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();

    if (error) {
      console.error("Budget delete failed", error);
      return NextResponse.json(
        { error: "Budget gagal dihapus." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Budget tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({ deleted: true });
  } catch {
    return NextResponse.json({ error: "Budget ID tidak valid." }, { status: 400 });
  }
}
