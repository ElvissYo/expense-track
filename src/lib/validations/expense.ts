import { isValid, parseISO } from "date-fns";
import { z } from "zod";

const emptyStringToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalText = (maxLength: number) =>
  z.preprocess(
    emptyStringToUndefined,
    z.string().trim().max(maxLength).optional().nullable(),
  );

const transactionDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal transaksi tidak valid.")
  .refine((value) => isValid(parseISO(value)), "Tanggal transaksi tidak valid.");

export const createExpenseSchema = z.object({
  amount: z.coerce
    .number()
    .positive("Nominal harus lebih besar dari nol.")
    .max(999_999_999_999, "Nominal terlalu besar."),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Kode mata uang harus terdiri dari tiga huruf.")
    .default("IDR"),
  merchant: optionalText(120),
  category_id: z.preprocess(
    emptyStringToUndefined,
    z.string().uuid("Kategori tidak valid.").optional().nullable(),
  ),
  description: optionalText(500),
  transaction_date: transactionDateSchema,
});

export const editableExpenseStatusSchema = z.enum([
  "confirmed",
  "needs_review",
  "ignored",
]);

export const updateExpenseSchema = z.object({
  id: z.string().uuid("Expense ID tidak valid."),
  amount: z.coerce
    .number()
    .positive("Nominal harus lebih besar dari nol.")
    .max(999_999_999_999, "Nominal terlalu besar."),
  currency: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{3}$/, "Kode mata uang harus terdiri dari tiga huruf.")
    .default("IDR"),
  merchant: optionalText(120),
  category_id: z.string().uuid("Kategori wajib dipilih."),
  description: optionalText(500),
  transaction_date: transactionDateSchema,
  status: editableExpenseStatusSchema,
  review_notes: optionalText(500),
});

export const deleteExpenseSchema = z.object({
  id: z.string().uuid("Expense ID tidak valid."),
});

export const reviewExpenseSchema = z.object({
  action: z.enum(["confirm", "ignore"]),
  review_notes: optionalText(500),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;
export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;
