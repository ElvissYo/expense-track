import { isValid, parseISO } from "date-fns";
import { z } from "zod";

const optionalText = (maxLength: number) =>
  z.preprocess(
    (value) =>
      typeof value === "string" && value.trim() === "" ? undefined : value,
    z.string().trim().max(maxLength).optional().nullable(),
  );

const periodFields = {
  month: z.coerce.number().int().min(1).max(12),
  year: z.coerce.number().int().min(2000).max(2100),
};

export const budgetPlanInputSchema = z.object({
  category_id: z.string().uuid().optional().nullable(),
  name: z.string().trim().min(1).max(120),
  amount: z.coerce.number().positive().max(999_999_999_999),
  ...periodFields,
  period_type: z.literal("monthly").default("monthly"),
  alert_threshold_percent: z.coerce.number().int().min(1).max(100).default(80),
  is_active: z.boolean().default(true),
});

export const budgetPlanUpdateSchema = budgetPlanInputSchema.extend({
  id: z.string().uuid(),
});

export const periodQuerySchema = z.object(periodFields);

export const plannedExpenseInputSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    planned_amount: z.coerce.number().positive().max(999_999_999_999),
    category_id: z.string().uuid().optional().nullable(),
    planned_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .refine((value) => isValid(parseISO(value)), "Tanggal rencana tidak valid."),
    status: z.enum(["planned", "completed", "cancelled"]).default("planned"),
    notes: optionalText(500),
  })
  .transform((value) => ({
    ...value,
    month: Number(value.planned_date.slice(5, 7)),
    year: Number(value.planned_date.slice(0, 4)),
  }));

export const plannedExpenseUpdateSchema = z.object({
  id: z.string().uuid(),
  title: z.string().trim().min(1).max(200),
  planned_amount: z.coerce.number().positive().max(999_999_999_999),
  category_id: z.string().uuid().optional().nullable(),
  planned_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => isValid(parseISO(value)), "Tanggal rencana tidak valid."),
  status: z.enum(["planned", "completed", "cancelled"]),
  notes: optionalText(500),
});

export const idSchema = z.string().uuid();
