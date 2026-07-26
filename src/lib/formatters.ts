import { format, parseISO } from "date-fns";
import { enUS } from "date-fns/locale";

export function formatCurrency(amount: number, currency = "IDR") {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatTransactionDate(value: string) {
  return format(parseISO(value), "d MMM yyyy", { locale: enUS });
}

export function formatMonth(value: Date) {
  return format(value, "MMMM yyyy", { locale: enUS });
}
