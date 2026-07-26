import { NextResponse } from "next/server";
import { z } from "zod";
import { formatJakartaDate } from "@/lib/dates";
import { findPotentialDuplicate } from "@/lib/duplicates";
import { createImportLog } from "@/lib/import-logs";
import { parseReceiptText } from "@/lib/parsers/receipt";
import { secretsMatch } from "@/lib/security";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 30;

const gmailImportSchema = z.object({
  body_text: z.string().max(50_000),
  external_id: z.string().trim().min(1).max(500),
  from: z.string().trim().max(500),
  received_at: z.string().datetime({ offset: true }),
  subject: z.string().trim().max(500),
  user_email: z.string().trim().toLowerCase().email(),
});

function metadata(input: z.infer<typeof gmailImportSchema>) {
  return {
    external_id: input.external_id,
    from: input.from,
    received_at: input.received_at,
    subject: input.subject,
  };
}

async function findSeededCategory(
  admin: ReturnType<typeof createAdminClient>,
  slug: string,
) {
  const { data, error } = await admin
    .from("categories")
    .select("id, name")
    .eq("slug", slug)
    .is("user_id", null)
    .single();

  if (error) {
    throw new Error(`Seeded category is missing: ${slug}`);
  }

  return data;
}

export async function POST(request: Request) {
  if (
    !secretsMatch(
      request.headers.get("x-import-secret"),
      process.env.GMAIL_IMPORT_SECRET,
    )
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const parsedInput = gmailImportSchema.safeParse(
    await request.json().catch(() => null),
  );

  if (!parsedInput.success) {
    return NextResponse.json(
      { error: "Invalid Gmail import payload" },
      { status: 400 },
    );
  }

  const input = parsedInput.data;
  const admin = createAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("email", input.user_email)
    .maybeSingle();

  if (profileError) {
    console.error("Gmail profile query failed", profileError);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  if (!profile) {
    return NextResponse.json(
      { error: "Dashboard profile was not found" },
      { status: 404 },
    );
  }

  const externalId = `gmail:${input.external_id}`;
  const { data: existingLog, error: existingLogError } = await admin
    .from("import_logs")
    .select("id, status")
    .eq("user_id", profile.id)
    .eq("source", "gmail")
    .eq("external_id", externalId)
    .maybeSingle();

  if (existingLogError) {
    console.error("Gmail import log query failed", existingLogError);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  if (existingLog) {
    return NextResponse.json({
      imported: false,
      reason: "already_processed",
      status: existingLog.status,
    });
  }

  const rawText = [
    `Subject: ${input.subject}`,
    `From: ${input.from}`,
    "",
    input.body_text,
  ].join("\n");
  const parsedReceipt = parseReceiptText(rawText);
  const fallbackDate = formatJakartaDate(new Date(input.received_at));

  // Guard against non-receipt mail (newsletters, promos, notifications) that slip
  // past the Gmail query. Without any currency marker there is nothing to book,
  // so skip the insert entirely instead of piling parser_failed rows into review.
  const hasCurrencySignal = /\b(?:rp|idr|rupiah)\b/i.test(rawText);

  if (!parsedReceipt.success && !hasCurrencySignal) {
    await createImportLog({
      admin,
      externalId,
      message: `Skipped non-receipt email: ${parsedReceipt.error}`,
      rawPayload: metadata(input),
      source: "gmail",
      status: "skipped_not_receipt",
      userId: profile.id,
    });

    return NextResponse.json({
      imported: false,
      reason: "not_a_receipt",
    });
  }

  if (!parsedReceipt.success) {
    const otherCategory = await findSeededCategory(admin, "other");
    const { data: expense, error } = await admin
      .from("expenses")
      .insert({
        user_id: profile.id,
        amount: null,
        currency: "IDR",
        category_id: otherCategory.id,
        description: input.subject || "Gmail receipt belum terbaca",
        source: "gmail",
        status: "parser_failed",
        transaction_date: fallbackDate,
        raw_text: rawText,
        external_id: externalId,
        parser_confidence: 0,
        parsed_items: [],
        original_input_type: "gmail_email",
        review_notes: parsedReceipt.error,
      })
      .select("id")
      .single();

    if (error) {
      console.error("Gmail parser failure insert failed", error);
      return NextResponse.json({ error: "Database error" }, { status: 500 });
    }

    await createImportLog({
      admin,
      expenseId: expense.id,
      externalId,
      message: parsedReceipt.error,
      rawPayload: metadata(input),
      source: "gmail",
      status: "needs_review",
      userId: profile.id,
    });

    return NextResponse.json({
      expense_id: expense.id,
      imported: true,
      status: "parser_failed",
    });
  }

  const transactionDate = parsedReceipt.data.transactionDate ?? fallbackDate;
  const duplicate = await findPotentialDuplicate({
    admin,
    amount: parsedReceipt.data.amount,
    merchant: parsedReceipt.data.merchant,
    transactionDate,
    userId: profile.id,
  });

  if (duplicate) {
    await createImportLog({
      admin,
      expenseId: duplicate.id,
      externalId,
      message: `Skipped potential duplicate from ${duplicate.source}.`,
      rawPayload: metadata(input),
      source: "gmail",
      status: "skipped_duplicate",
      userId: profile.id,
    });

    return NextResponse.json({
      duplicate_expense_id: duplicate.id,
      imported: false,
      reason: "potential_duplicate",
    });
  }

  const category = await findSeededCategory(
    admin,
    parsedReceipt.data.categorySlug,
  );
  // Only auto-confirm high-confidence parses. Lower-confidence ones (e.g. a lone
  // currency amount with no explicit total label) are still booked but held for
  // manual review so a wrong amount never lands silently in the ledger.
  const autoConfirm = parsedReceipt.data.parserConfidence >= 0.7;
  const { data: expense, error } = await admin
    .from("expenses")
    .insert({
      user_id: profile.id,
      amount: parsedReceipt.data.amount,
      currency: "IDR",
      merchant: parsedReceipt.data.merchant,
      category_id: category.id,
      description: input.subject || `Gmail receipt: ${parsedReceipt.data.merchant}`,
      source: "gmail",
      status: autoConfirm ? "confirmed" : "needs_review",
      transaction_date: transactionDate,
      raw_text: rawText,
      external_id: externalId,
      parser_confidence: parsedReceipt.data.parserConfidence,
      parsed_items: [],
      original_input_type: "gmail_email",
    })
    .select("id")
    .single();

  if (error) {
    console.error("Gmail expense insert failed", error);
    return NextResponse.json({ error: "Database error" }, { status: 500 });
  }

  await createImportLog({
    admin,
    expenseId: expense.id,
    externalId,
    message: autoConfirm
      ? "Gmail receipt imported and auto-confirmed."
      : "Gmail receipt imported with low confidence; awaiting review.",
    rawPayload: metadata(input),
    source: "gmail",
    status: autoConfirm ? "imported" : "needs_review",
    userId: profile.id,
  });

  return NextResponse.json({
    expense_id: expense.id,
    imported: true,
    status: autoConfirm ? "confirmed" : "needs_review",
  });
}
