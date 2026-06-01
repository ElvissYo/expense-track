import { NextResponse } from "next/server";
import { z, ZodError } from "zod";
import { getAuthenticatedContext } from "@/lib/auth";
import { expenseSelect, normalizeExpense } from "@/lib/expenses";
import { reviewExpenseSchema } from "@/lib/validations/expense";

const expenseIdSchema = z.string().uuid();

type ReviewRouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: ReviewRouteContext) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const id = expenseIdSchema.parse((await context.params).id);
    const input = reviewExpenseSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("expenses")
      .update({
        status: input.action === "confirm" ? "confirmed" : "ignored",
        review_notes: input.review_notes ?? null,
      })
      .eq("id", id)
      .eq("user_id", userId)
      .in(
        "status",
        input.action === "confirm"
          ? ["needs_review"]
          : ["needs_review", "ocr_failed", "parser_failed"],
      )
      .select(expenseSelect)
      .maybeSingle();

    if (error) {
      console.error("Expense review failed", error);
      return NextResponse.json(
        { error: "Database tidak dapat memproses review." },
        { status: 500 },
      );
    }

    if (!data) {
      return NextResponse.json(
        { error: "Expense review tidak ditemukan atau sudah diproses." },
        { status: 404 },
      );
    }

    return NextResponse.json({ expense: normalizeExpense(data) });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Data review tidak valid." },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Request body harus berupa JSON yang valid." },
      { status: 400 },
    );
  }
}
