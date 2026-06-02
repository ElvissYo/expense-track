const indonesianMonths = new Map([
  ["januari", 1],
  ["jan", 1],
  ["februari", 2],
  ["feb", 2],
  ["maret", 3],
  ["mar", 3],
  ["april", 4],
  ["apr", 4],
  ["mei", 5],
  ["juni", 6],
  ["jun", 6],
  ["juli", 7],
  ["jul", 7],
  ["agustus", 8],
  ["agu", 8],
  ["september", 9],
  ["sep", 9],
  ["oktober", 10],
  ["okt", 10],
  ["november", 11],
  ["nov", 11],
  ["desember", 12],
  ["des", 12],
]);

export type ResolvedDateRange =
  | {
      kind: "resolved";
      dateFrom: string;
      dateTo: string;
      label: string;
    }
  | {
      kind: "ambiguous";
      reason: string;
    }
  | {
      kind: "none";
    };

function dateKeyInTimeZone(date: Date, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      day: "2-digit",
      month: "2-digit",
      timeZone,
      year: "numeric",
    })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
}

function addDays(dateKey: string, amount: number) {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function startOfWeek(dateKey: string) {
  const day = new Date(`${dateKey}T00:00:00.000Z`).getUTCDay();
  return addDays(dateKey, day === 0 ? -6 : 1 - day);
}

function startOfMonth(dateKey: string) {
  return `${dateKey.slice(0, 8)}01`;
}

function endOfMonth(dateKey: string) {
  const [year, month] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
}

function previousMonth(dateKey: string) {
  const [year, month] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 2, 1)).toISOString().slice(0, 10);
}

function isValidDateKey(dateKey: string) {
  const parsed = new Date(`${dateKey}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === dateKey;
}

export function currentMonthDate(
  referenceDate = new Date(),
  timeZone = "Asia/Jakarta",
) {
  return startOfMonth(dateKeyInTimeZone(referenceDate, timeZone));
}

export function monthDateRange(month: string) {
  return {
    dateFrom: startOfMonth(month),
    dateTo: endOfMonth(month),
  };
}

export function resolveIndonesianDateRange(
  text: string,
  referenceDate = new Date(),
  timeZone = "Asia/Jakarta",
): ResolvedDateRange {
  const normalized = text.toLowerCase().replace(/\s+/g, " ").trim();
  const today = dateKeyInTimeZone(referenceDate, timeZone);

  if (/\bkemarin\b/.test(normalized)) {
    const yesterday = addDays(today, -1);
    return {
      kind: "resolved",
      dateFrom: yesterday,
      dateTo: yesterday,
      label: "kemarin",
    };
  }

  if (/\bhari ini\b/.test(normalized)) {
    return {
      kind: "resolved",
      dateFrom: today,
      dateTo: today,
      label: "hari ini",
    };
  }

  if (/\bminggu lalu\b/.test(normalized)) {
    const thisWeek = startOfWeek(today);
    return {
      kind: "resolved",
      dateFrom: addDays(thisWeek, -7),
      dateTo: addDays(thisWeek, -1),
      label: "minggu lalu",
    };
  }

  if (/\bminggu ini\b/.test(normalized)) {
    return {
      kind: "resolved",
      dateFrom: startOfWeek(today),
      dateTo: today,
      label: "minggu ini",
    };
  }

  if (/\bbulan lalu\b/.test(normalized)) {
    const month = previousMonth(today);
    return {
      kind: "resolved",
      ...monthDateRange(month),
      label: "bulan lalu",
    };
  }

  if (/\bbulan ini\b/.test(normalized)) {
    return {
      kind: "resolved",
      ...monthDateRange(today),
      label: "bulan ini",
    };
  }

  const namedDate = normalized.match(
    /\b(?:tanggal\s+)?(\d{1,2})\s+(jan(?:uari)?|feb(?:ruari)?|mar(?:et)?|apr(?:il)?|mei|jun(?:i)?|jul(?:i)?|agu(?:stus)?|sep(?:tember)?|okt(?:ober)?|nov(?:ember)?|des(?:ember)?)(?:\s+(\d{4}))?\b/,
  );

  if (namedDate) {
    const [, rawDay, rawMonth, rawYear] = namedDate;
    const month = indonesianMonths.get(rawMonth);
    const year = rawYear ?? today.slice(0, 4);
    const dateKey = `${year}-${String(month).padStart(2, "0")}-${String(Number(rawDay)).padStart(2, "0")}`;

    if (!month || !isValidDateKey(dateKey)) {
      return {
        kind: "ambiguous",
        reason: "Tanggal yang disebutkan tidak valid.",
      };
    }

    return {
      kind: "resolved",
      dateFrom: dateKey,
      dateTo: dateKey,
      label: namedDate[0],
    };
  }

  const isoDate = normalized.match(/\b(\d{4}-\d{2}-\d{2})\b/);

  if (isoDate) {
    if (!isValidDateKey(isoDate[1])) {
      return {
        kind: "ambiguous",
        reason: "Tanggal yang disebutkan tidak valid.",
      };
    }

    return {
      kind: "resolved",
      dateFrom: isoDate[1],
      dateTo: isoDate[1],
      label: isoDate[1],
    };
  }

  if (/\btanggal\s+\d{1,2}\b/.test(normalized)) {
    return {
      kind: "ambiguous",
      reason: "Bulan untuk tanggal tersebut belum disebutkan.",
    };
  }

  return { kind: "none" };
}
