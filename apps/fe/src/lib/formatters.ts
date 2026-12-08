import { APP_CURRENCY, APP_NAME } from "@shiftly/shared";

export const webEnv = {
  apiUrl: (process.env.NEXT_PUBLIC_API_URL || "/api/v1").trim().replace(/\/+$/, ""),
  appName: process.env.NEXT_PUBLIC_APP_NAME ?? APP_NAME,
};

const krwFormatters: Partial<Record<"en" | "ko", Intl.NumberFormat>> = {};
const integerFormatters: Partial<Record<"en" | "ko", Intl.NumberFormat>> = {};

export function formatKrw(amount: number, locale: "en" | "ko" = "en"): string {
  if (locale === "ko") {
    const formatter = (krwFormatters.ko ??= new Intl.NumberFormat("ko-KR", {
      maximumFractionDigits: 0,
    }));
    return `${formatter.format(amount)}원`;
  }
  const formatter = (krwFormatters.en ??= new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: APP_CURRENCY,
    maximumFractionDigits: 0,
  }));
  return formatter.format(amount);
}

/** Compact KRW integer for narrow calendar cells (no currency symbol; abbreviates ≥ 1,000,000 as K). */
export function formatKrwCell(amount: number, locale: "en" | "ko" = "en"): string {
  const formatter = (integerFormatters[locale] ??= new Intl.NumberFormat(
    locale === "ko" ? "ko-KR" : "en-US",
    { maximumFractionDigits: 0 },
  ));
  if (amount >= 1_000_000) {
    return `${formatter.format(Math.trunc(amount / 1000))}K`;
  }
  return formatter.format(amount);
}

export function formatDurationMinutes(totalMinutes: number, locale: "en" | "ko" = "en"): string {
  const safeMinutes = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  if (locale === "ko") {
    return minutes > 0 ? `${hours}시간 ${minutes}분` : `${hours}시간`;
  }
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function formatHoursCompact(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${hours}h ${String(minutes).padStart(2, "0")}m`;
}
