const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * Converts a KST business date (`YYYY-MM-DD`) and wall-clock `HH:mm` start/end times
 * into UTC instants, automatically rolling `endAt` to the next day for overnight shifts.
 */
export function resolveKstShiftInterval(
  workDate: string,
  startTime: string,
  endTime: string,
): { startAt: Date; endAt: Date; grossMinutes: number } {
  if (!DATE_REGEX.test(workDate) || !TIME_REGEX.test(startTime) || !TIME_REGEX.test(endTime)) {
    throw new Error("INVALID_DATE_OR_TIME");
  }

  if (startTime === endTime) {
    throw new Error("INVALID_TIME_RANGE");
  }

  const startUtcMs = kstWallClockToUtc(workDate, startTime).getTime();
  let endUtcMs = kstWallClockToUtc(workDate, endTime).getTime();

  if (endUtcMs < startUtcMs) {
    endUtcMs += 24 * 60 * 60 * 1000;
  }

  const grossMinutes = Math.round((endUtcMs - startUtcMs) / 60_000);
  if (grossMinutes <= 0 || grossMinutes >= 24 * 60) {
    throw new Error("INVALID_TIME_RANGE");
  }

  return {
    startAt: new Date(startUtcMs),
    endAt: new Date(endUtcMs),
    grossMinutes,
  };
}

export function calculateWorkingMinutes(grossMinutes: number, unpaidBreakMinutes: number): number {
  if (!Number.isInteger(grossMinutes) || grossMinutes <= 0) {
    throw new Error("INVALID_GROSS_DURATION");
  }
  if (!Number.isInteger(unpaidBreakMinutes) || unpaidBreakMinutes < 0) {
    throw new Error("INVALID_UNPAID_BREAK");
  }
  const workingMinutes = grossMinutes - unpaidBreakMinutes;
  if (workingMinutes <= 0) {
    throw new Error("INVALID_WORKING_DURATION");
  }
  return workingMinutes;
}

export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

export function toDateOnlyUtc(dateStr: string): Date {
  if (!DATE_REGEX.test(dateStr)) {
    throw new Error("INVALID_DATE_OR_TIME");
  }
  const parts = dateStr.split("-").map(Number);
  const year = parts[0]!;
  const month = parts[1]!;
  const day = parts[2]!;
  const date = new Date(Date.UTC(year, month - 1, day, 0, 0, 0, 0));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    throw new Error("INVALID_DATE_OR_TIME");
  }
  return date;
}

export function formatDateOnlyUtc(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getCurrentKstDateString(now: Date = new Date()): string {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  return formatDateOnlyUtc(kst);
}

export function getCurrentKstYearMonth(now: Date = new Date()): { year: number; month: number } {
  const kst = new Date(now.getTime() + KST_OFFSET_MS);
  return {
    year: kst.getUTCFullYear(),
    month: kst.getUTCMonth() + 1,
  };
}

export function getMonthDateRangeUtc(
  year: number,
  month: number,
): { startDate: Date; endDate: Date } {
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new Error("INVALID_YEAR_MONTH");
  }
  const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const endDate = new Date(Date.UTC(year, month, 0, 0, 0, 0, 0));
  return { startDate, endDate };
}

export function isFutureActualWork(workDate: string, endAt: Date, now: Date = new Date()): boolean {
  const todayKst = getCurrentKstDateString(now);
  if (workDate > todayKst) {
    return true;
  }
  return endAt.getTime() > now.getTime();
}

export function formatUtcInstantToKstHhMm(instant: Date): string {
  const kst = new Date(instant.getTime() + KST_OFFSET_MS);
  const hh = String(kst.getUTCHours()).padStart(2, "0");
  const mm = String(kst.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function kstWallClockToUtc(dateStr: string, timeStr: string): Date {
  if (!TIME_REGEX.test(timeStr)) throw new Error("INVALID_DATE_OR_TIME");
  const dateOnly = toDateOnlyUtc(dateStr);
  const [hourStr, minuteStr] = timeStr.split(":");
  const hour = Number(hourStr);
  const minute = Number(minuteStr);

  return new Date(
    Date.UTC(
      dateOnly.getUTCFullYear(),
      dateOnly.getUTCMonth(),
      dateOnly.getUTCDate(),
      hour,
      minute,
      0,
      0,
    ) - KST_OFFSET_MS,
  );
}
