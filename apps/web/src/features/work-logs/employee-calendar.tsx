"use client";

import type { DayCellContentArg, DayCellMountArg } from "@fullcalendar/core";
import koLocale from "@fullcalendar/core/locales/ko";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import { useTranslations } from "next-intl";
import { memo, useCallback, useEffect, useMemo, useRef } from "react";
import { getEmployeeColor } from "@/lib/employee-colors";
import {
  formatDurationMinutes,
  formatHoursCompact,
  formatKrw,
  formatKrwCell,
} from "@/lib/formatters";
import { formatKstYearMonth } from "@/lib/kst";

export interface EmployeeDayTotals {
  minutes: number;
  wage: number;
  hasPending: boolean;
  hasNeedsFix: boolean;
}

const plugins = [dayGridPlugin, interactionPlugin];
const mobileDayHeaderFormat = { weekday: "narrow" } as const;
const desktopDayHeaderFormat = { weekday: "short" } as const;
const pastDayClass = ["shiftly-past-day"];
const emptyDayClass: string[] = [];

function prepareDayCell({ el }: DayCellMountArg) {
  // Let the gridcell derive its name from all visible content and let the day button announce the date.
  el.removeAttribute("aria-labelledby");
  const navlink = el.querySelector<HTMLElement>("[data-navlink]");
  if (navlink) {
    navlink.removeAttribute("title");
    navlink.setAttribute("role", "button");
    navlink.addEventListener("keydown", (event: KeyboardEvent) => {
      if (event.key === " ") {
        event.preventDefault();
        navlink.click();
      }
    });
  }
}

interface EmployeeCalendarProps {
  monthDate: string;
  today: string;
  locale: "en" | "ko";
  isMobile: boolean;
  employeeId: string;
  dailyTotals: ReadonlyMap<string, EmployeeDayTotals>;
  onDayClick: (date: string) => void;
  onReady: () => void;
}

export const EmployeeCalendar = memo(function EmployeeCalendar({
  monthDate,
  today,
  locale,
  isMobile,
  employeeId,
  dailyTotals,
  onDayClick,
  onReady,
}: EmployeeCalendarProps) {
  const calendarRef = useRef<FullCalendar | null>(null);
  const tStatus = useTranslations("status");
  const empColor = useMemo(() => getEmployeeColor(employeeId), [employeeId]);
  const dateLabels = useMemo(
    () => new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-US", { dateStyle: "full", timeZone: "UTC" }),
    [locale],
  );

  useEffect(() => {
    let cancelled = false;
    const targetYearMonth = monthDate.slice(0, 7);

    queueMicrotask(() => {
      if (cancelled) return;
      const api = calendarRef.current?.getApi();
      if (!api) return;
      if (formatKstYearMonth(api.getDate()) !== targetYearMonth) {
        api.gotoDate(monthDate);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [monthDate]);

  useEffect(onReady, [onReady]);

  const dayClasses = useCallback(
    ({ date }: DayCellContentArg) => {
      const ymd = date.toISOString().slice(0, 10);
      return ymd > today && !dailyTotals.has(ymd) ? pastDayClass : emptyDayClass;
    },
    [dailyTotals, today],
  );

  const handleDateClick = useCallback(
    (arg: DateClickArg) => {
      if (arg.jsEvent.target instanceof Element && arg.jsEvent.target.closest("[data-navlink]")) {
        return;
      }
      onDayClick(arg.dateStr.slice(0, 10));
    },
    [onDayClick],
  );

  const handleDateLink = useCallback(
    (date: Date, event: UIEvent) => {
      event.preventDefault();
      onDayClick(date.toISOString().slice(0, 10));
    },
    [onDayClick],
  );

  const renderDay = useCallback(
    (arg: DayCellContentArg) => {
      const ymd = arg.date.toISOString().slice(0, 10);
      const dayOfWeek = arg.date.getUTCDay();
      const stats = dailyTotals.get(ymd);
      const isPast = ymd < today;

      const dayNumberColor = arg.isToday
        ? "bg-[#2563EB] text-white"
        : dayOfWeek === 0
          ? "text-red-600 lg:text-[#334155]"
          : dayOfWeek === 6
            ? "text-blue-600 lg:text-[#334155]"
            : isPast && !stats
              ? "text-[#64748B]"
              : "text-[#334155]";

      const srSummary = stats
        ? `${dateLabels.format(arg.date)}, ${formatDurationMinutes(stats.minutes, locale)}, ${formatKrw(stats.wage, locale)}, ${tStatus(
            stats.hasNeedsFix ? "needsCorrection" : stats.hasPending ? "pending" : "approved",
          )}`
        : dateLabels.format(arg.date);

      return (
        <div className="grid h-full w-full min-w-0 grid-rows-[22px_18px_auto] content-start gap-1 sm:grid-rows-[24px_20px_auto] lg:flex lg:flex-col lg:items-stretch lg:justify-between lg:gap-1">
          {/* Tier 1: Day number (top-left) + status dot (top-right) */}
          <div className="flex w-full items-center justify-between gap-0.5">
            <span
              className={
                arg.isToday
                  ? "inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-[#2563EB] px-1 text-[12px] leading-none font-semibold text-white lg:h-5 lg:min-w-5 lg:text-xs"
                  : `inline-flex h-[22px] items-center px-0.5 text-[12px] leading-none font-semibold sm:px-1 lg:h-5 lg:text-xs ${dayNumberColor}`
              }
            >
              {arg.dayNumberText}
            </span>
            <span className="sr-only">{srSummary}</span>
            {stats ? (
              <span
                aria-hidden="true"
                className={`mr-0.5 size-1.5 shrink-0 rounded-full ${
                  stats.hasNeedsFix
                    ? "bg-red-500"
                    : stats.hasPending
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                }`}
              />
            ) : null}
          </div>

          {/* Tier 2: Full-width hours pill (fixed height 17px mobile / 20px tablet) */}
          <div className="flex h-[17px] w-full min-w-0 items-center sm:h-[20px] lg:h-auto">
            {stats ? (
              <div
                style={
                  isMobile
                    ? undefined
                    : { backgroundColor: empColor.bg, color: empColor.text }
                }
                className="flex h-full w-full items-center justify-center truncate rounded-[4px] bg-[#E8EFFB] px-0.5 text-center text-[10px] leading-none font-semibold tracking-tight text-[#1E3A8A] tabular-nums sm:text-[11px] sm:tracking-normal lg:block lg:rounded lg:px-1 lg:py-0.5 lg:leading-4"
              >
                {formatHoursCompact(stats.minutes)}
              </div>
            ) : null}
          </div>

          {/* Tier 3: Right-aligned wage (compact on mobile, full on desktop) */}
          <div className="flex w-full min-w-0 items-end justify-end lg:mt-auto lg:justify-center">
            {stats ? (
              <span className="w-full truncate text-right text-[10px] leading-tight font-semibold whitespace-nowrap text-emerald-700 tabular-nums sm:text-[11px] lg:text-center lg:text-[10px] lg:leading-3 lg:tracking-tighter">
                <span className="lg:hidden">{formatKrwCell(stats.wage, locale)}</span>
                <span className="hidden lg:inline">{formatKrw(stats.wage, locale)}</span>
              </span>
            ) : null}
          </div>
        </div>
      );
    },
    [dailyTotals, dateLabels, empColor, isMobile, locale, tStatus, today],
  );

  return (
    <FullCalendar
      ref={calendarRef}
      plugins={plugins}
      initialView="dayGridMonth"
      initialDate={monthDate}
      timeZone="Asia/Seoul"
      locale={locale === "ko" ? koLocale : "en"}
      headerToolbar={false}
      dayHeaderFormat={isMobile ? mobileDayHeaderFormat : desktopDayHeaderFormat}
      editable={false}
      selectable={false}
      height={isMobile ? "100%" : "auto"}
      fixedWeekCount={false}
      navLinks
      navLinkDayClick={handleDateLink}
      dayCellClassNames={dayClasses}
      dayCellDidMount={prepareDayCell}
      dayCellContent={renderDay}
      dateClick={handleDateClick}
    />
  );
});
