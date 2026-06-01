import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeMerchant } from "@/lib/merchant";

export async function findPotentialDuplicate({
  admin,
  amount,
  merchant,
  transactionDate,
  userId,
}: {
  admin: SupabaseClient;
  amount: number;
  merchant: string | null;
  transactionDate: string;
  userId: string;
}) {
  const normalizedMerchant = normalizeMerchant(merchant);

  if (!normalizedMerchant) {
    return null;
  }

  const { data, error } = await admin
    .from("expenses")
    .select("id, merchant, source, status")
    .eq("user_id", userId)
    .eq("amount", amount)
    .eq("transaction_date", transactionDate)
    .neq("status", "ignored")
    .limit(20);

  if (error) {
    throw new Error("Duplicate expense query failed.");
  }

  return (
    data?.find(
      (expense) => normalizeMerchant(expense.merchant) === normalizedMerchant,
    ) ?? null
  );
}
