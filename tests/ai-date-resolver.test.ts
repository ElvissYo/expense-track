import { describe, expect, it } from "vitest";
import {
  currentMonthDate,
  resolveIndonesianDateRange,
} from "@/lib/ai/date-resolver";

const referenceDate = new Date("2026-06-02T03:00:00.000Z");

describe("resolveIndonesianDateRange", () => {
  it("resolves yesterday in Jakarta time", () => {
    expect(resolveIndonesianDateRange("kemarin gojek 18 ribu", referenceDate)).toEqual({
      kind: "resolved",
      dateFrom: "2026-06-01",
      dateTo: "2026-06-01",
      label: "kemarin",
    });
  });

  it("resolves a named Indonesian date using the current year", () => {
    expect(
      resolveIndonesianDateRange("transaksi tanggal 12 Mei apa aja?", referenceDate),
    ).toEqual({
      kind: "resolved",
      dateFrom: "2026-05-12",
      dateTo: "2026-05-12",
      label: "tanggal 12 mei",
    });
  });

  it("asks for clarification when the month is omitted", () => {
    expect(resolveIndonesianDateRange("hapus transaksi tanggal 12", referenceDate)).toEqual({
      kind: "ambiguous",
      reason: "Bulan untuk tanggal tersebut belum disebutkan.",
    });
  });

  it("returns the first day for the current month", () => {
    expect(currentMonthDate(referenceDate)).toBe("2026-06-01");
  });
});
