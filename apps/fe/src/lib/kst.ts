import { TZDate } from "@date-fns/tz";
import { calculateBaseWageKrw } from "@shiftly/shared";
import { format } from "date-fns";
import { enUS, ko } from "date-fns/locale";

export const KST_TZ = "Asia/Seoul";

export function getKstNow(): TZDate {
  return new TZDate(new Date(), KST_TZ);
}

export function getCurrentKstDateStr(): string {
  return format(getKstNow(), "yyyy-MM-dd");
}

export function formatKstYearMonth(date: Date): string {
  return format(new TZDate(date, KST_TZ), "yyyy-MM");
}

export function getCurrentKstYearMonth(): { year: number; month: number } {
  const now = getKstNow();
  return {
    year: now.getFullYear(),
    month: now.getMonth() + 1,
  };
}

export function getMonthBoundsYmd(year: number, month: number): { from: string; to: string } {
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  return {
    from: formatUtcYmd(start),
    to: formatUtcYmd(end),
  };
}

export function formatUtcYmd(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function formatMonthYearLabel(year: number, month: number, locale: "en" | "ko"): string {
  const d = new Date(year, month - 1, 1);
  return format(d, locale === "ko" ? "yyyy년 M월" : "MMMM yyyy", {
    locale: locale === "ko" ? ko : enUS,
  });
}

export function formatYmdDisplay(ymd: string, locale: "en" | "ko"): string {
  const [y, m, d] = ymd.split("-").map(Number);
  if (!y || !m || !d) return ymd;
  const date = new Date(y, m - 1, d);
  return format(date, locale === "ko" ? "M월 d일 (EEE)" : "EEE, MMM d", {
    locale: locale === "ko" ? ko : enUS,
  });
}

export function previewShiftCalculation(
  startTime: string,
  endTime: string,
  unpaidBreakMinutes: number,
  hourlyWage: number | null,
): {
  valid: boolean;
  isOvernight: boolean;
  workingMinutes: number;
  estimatedWage: number;
} {
  const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (!timeRegex.test(startTime) || !timeRegex.test(endTime) || startTime === endTime) {
    return { valid: false, isOvernight: false, workingMinutes: 0, estimatedWage: 0 };
  }

  const [sh, sm] = startTime.split(":").map(Number);
  const [eh, em] = endTime.split(":").map(Number);
  const startMin = (sh ?? 0) * 60 + (sm ?? 0);
  let endMin = (eh ?? 0) * 60 + (em ?? 0);
  const isOvernight = endMin < startMin;
  if (isOvernight) {
    endMin += 24 * 60;
  }

  const gross = endMin - startMin;
  const breakSafe = Number.isFinite(unpaidBreakMinutes) ? unpaidBreakMinutes : 0;
  if (breakSafe < 0 || breakSafe >= gross) {
    return { valid: false, isOvernight, workingMinutes: 0, estimatedWage: 0 };
  }

  const workingMinutes = gross - breakSafe;
  const wage =
    hourlyWage && hourlyWage > 0 && Number.isInteger(hourlyWage)
      ? calculateBaseWageKrw(workingMinutes, hourlyWage)
      : 0;

  return {
    valid: true,
    isOvernight,
    workingMinutes,
    estimatedWage: wage,
  };
}
