import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { getAuthenticatedContext } from "@/lib/auth";
import { expenseSelect, normalizeExpense } from "@/lib/expenses";
import {
  createExpenseSchema,
  deleteExpenseSchema,
  updateExpenseSchema,
} from "@/lib/validations/expense";

function validationResponse(error: ZodError) {
  return NextResponse.json(
    {
      error: "Data expense tidak valid.",
      fields: error.flatten().fieldErrors,
    },
    { status: 400 },
  );
}

function databaseError(operation: string, error: unknown) {
  console.error(`Expense ${operation} failed`, error);
  return NextResponse.json(
    { error: "Database tidak dapat memproses permintaan." },
    { status: 500 },
  );
}

export async function GET() {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("expenses")
    .select(expenseSelect)
    .eq("user_id", userId)
    .order("transaction_date", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    return databaseError("list", error);
  }

  return NextResponse.json({ expenses: (data ?? []).map(normalizeExpense) });
}

export async function POST(request: Request) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = createExpenseSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("expenses")
      .insert({
        user_id: userId,
        amount: input.amount,
        currency: input.currency,
        merchant: input.merchant ?? null,
        category_id: input.category_id ?? null,
        description: input.description ?? null,
        transaction_date: input.transaction_date,
        source: "manual",
        status: "confirmed",
        original_input_type: "manual_form",
      })
      .select(expenseSelect)
      .single();

    if (error) {
      return databaseError("create", error);
    }

    return NextResponse.json(
      { expense: normalizeExpense(data) },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return validationResponse(error);
    }

    return NextResponse.json(
      { error: "Request body harus berupa JSON yang valid." },
      { status: 400 },
    );
  }
}

export async function PATCH(request: Request) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const input = updateExpenseSchema.parse(await request.json());
    const { id, ...changes } = input;
    const { data, error } = await supabase
      .from("expenses")
      .update({
        ...changes,
        merchant: changes.merchant ?? null,
        description: changes.description ?? null,
        review_notes: changes.review_notes ?? null,
      })
      .eq("id", id)
      .eq("user_id", userId)
      .select(expenseSelect)
      .maybeSingle();

    if (error) {
      return databaseError("update", error);
    }

    if (!data) {
      return NextResponse.json(
        { error: "Expense tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({ expense: normalizeExpense(data) });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationResponse(error);
    }

    return NextResponse.json(
      { error: "Request body harus berupa JSON yang valid." },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request) {
  const { supabase, userId } = await getAuthenticatedContext();

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = deleteExpenseSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("expenses")
      .delete()
      .eq("id", id)
      .eq("user_id", userId)
      .select("id")
      .maybeSingle();

    if (error) {
      return databaseError("delete", error);
    }

    if (!data) {
      return NextResponse.json(
        { error: "Expense tidak ditemukan." },
        { status: 404 },
      );
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    if (error instanceof ZodError) {
      return validationResponse(error);
    }

    return NextResponse.json(
      { error: "Request body harus berupa JSON yang valid." },
      { status: 400 },
    );
  }
}
