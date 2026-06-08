import { format, subDays, subMonths } from "date-fns";
import { normalizeText } from "@/lib/nlp/normalizeText";
import type { DateExtractionResult, DateMatch } from "@/lib/nlp/types";

const monthNumbers: Record<string, number> = {
  januari: 0,
  jan: 0,
  februari: 1,
  feb: 1,
  maret: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  juni: 5,
  jun: 5,
  juli: 6,
  jul: 6,
  agustus: 7,
  agu: 7,
  ags: 7,
  september: 8,
  sep: 8,
  oktober: 9,
  okt: 9,
  november: 10,
  nov: 10,
  desember: 11,
  des: 11,
};

const weekdayNumbers: Record<string, number> = {
  minggu: 0,
  senin: 1,
  selasa: 2,
  rabu: 3,
  kamis: 4,
  jumat: 5,
  sabtu: 6,
};

function toIsoDate(value: Date) {
  return format(value, "yyyy-MM-dd");
}

function dateInCurrentMonth(referenceDate: Date, day: number) {
  const result = new Date(referenceDate);
  result.setDate(day);
  return result.getMonth() === referenceDate.getMonth() ? result : null;
}

function dateFromMonthName(referenceDate: Date, day: number, monthName: string) {
  const month = monthNumbers[monthName];

  if (month === undefined) {
    return null;
  }

  const result = new Date(referenceDate);
  result.setMonth(month, day);
  return result.getMonth() === month ? result : null;
}

function dateFromNumericParts(
  referenceDate: Date,
  day: number,
  month: number,
  year?: number,
) {
  const result = new Date(referenceDate);
  result.setFullYear(year ?? referenceDate.getFullYear(), month - 1, day);
  return result.getMonth() === month - 1 ? result : null;
}

function mostRecentWeekday(referenceDate: Date, targetDay: number) {
  const currentDay = referenceDate.getDay();
  const diff = currentDay >= targetDay ? currentDay - targetDay : currentDay + 7 - targetDay;
  return subDays(referenceDate, diff);
}

function firstMatch(matches: DateMatch[]) {
  return matches.find((match) => match.date !== null)?.date ?? null;
}

export function extractDates(
  text: string,
  referenceDate = new Date(),
): DateExtractionResult {
  const normalized = normalizeText(text);
  const matches: DateMatch[] = [];
  const warnings: string[] = [];

  if (/\bbesok\b/.test(normalized)) {
    warnings.push("Detected future date 'besok'; not used as expense date.");
    matches.push({
      confidence: 0.7,
      date: null,
      kind: "future_relative",
      raw: "besok",
    });
  }

  if (/\b(?:hari ini|tadi(?: malam| pagi| siang| sore)?)\b/.test(normalized)) {
    matches.push({
      confidence: 0.92,
      date: toIsoDate(referenceDate),
      kind: "today",
      raw:
        normalized.match(
          /\b(?:hari ini|tadi(?: malam| pagi| siang| sore)?)\b/,
        )?.[0] ?? "hari ini",
    });
  }

  if (/\bkemarin\b/.test(normalized)) {
    matches.push({
      confidence: 0.9,
      date: toIsoDate(subDays(referenceDate, 1)),
      kind: "past_relative",
      raw: "kemarin",
    });
  }

  if (/\bminggu lalu\b/.test(normalized)) {
    matches.push({
      confidence: 0.82,
      date: toIsoDate(subDays(referenceDate, 7)),
      kind: "past_relative",
      raw: "minggu lalu",
    });
  }

  if (/\bbulan lalu\b/.test(normalized)) {
    matches.push({
      confidence: 0.65,
      date: toIsoDate(subMonths(referenceDate, 1)),
      kind: "month_relative",
      raw: "bulan lalu",
    });
  }

  if (/\blusa\b/.test(normalized)) {
    warnings.push("Detected future date 'lusa'; not used as expense date.");
    matches.push({
      confidence: 0.55,
      date: null,
      kind: "future_relative",
      raw: "lusa",
    });
  }

  const dayOfMonthMatch = normalized.match(/\b(?:tanggal|tgl)\s+(\d{1,2})\b/);

  if (dayOfMonthMatch) {
    const day = Number(dayOfMonthMatch[1]);
    const date = dateInCurrentMonth(referenceDate, day);

    matches.push({
      confidence: 0.82,
      date: date ? toIsoDate(date) : null,
      kind: "day_of_month",
      raw: dayOfMonthMatch[0],
    });

    if (!date) {
      warnings.push(`Invalid day-of-month date: ${dayOfMonthMatch[0]}.`);
    }
  }

  const monthDateMatch = normalized.match(
    /\b(\d{1,2})\s+(januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|ags|september|sep|oktober|okt|november|nov|desember|des)\b/,
  );

  if (monthDateMatch) {
    const date = dateFromMonthName(
      referenceDate,
      Number(monthDateMatch[1]),
      monthDateMatch[2],
    );

    matches.push({
      confidence: 0.86,
      date: date ? toIsoDate(date) : null,
      kind: "month_date",
      raw: monthDateMatch[0],
    });
  }

  const numericDateMatch = normalized.match(
    /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/,
  );

  if (numericDateMatch) {
    const rawYear = numericDateMatch[3];
    const parsedYear = rawYear
      ? Number(rawYear.length === 2 ? `20${rawYear}` : rawYear)
      : undefined;
    const date = dateFromNumericParts(
      referenceDate,
      Number(numericDateMatch[1]),
      Number(numericDateMatch[2]),
      parsedYear,
    );

    matches.push({
      confidence: parsedYear ? 0.88 : 0.72,
      date: date ? toIsoDate(date) : null,
      kind: "numeric_date",
      raw: numericDateMatch[0],
    });
  }

  if (!/\bminggu lalu\b/.test(normalized)) {
    const weekdayMatch = normalized.match(
      /\b(?:hari\s+)?(senin|selasa|rabu|kamis|jumat|sabtu|minggu)\b/,
    );

    if (weekdayMatch) {
      const weekday = weekdayNumbers[weekdayMatch[1]];

      matches.push({
        confidence: 0.75,
        date:
          weekday === undefined
            ? null
            : toIsoDate(mostRecentWeekday(referenceDate, weekday)),
        kind: "weekday",
        raw: weekdayMatch[0],
      });
    }
  }

  return {
    matches,
    transactionDate: firstMatch(matches),
    warnings,
  };
}
