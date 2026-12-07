"use client";

import type { DayCellContentArg, DayCellMountArg } from "@fullcalendar/core";
import koLocale from "@fullcalendar/core/locales/ko";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import { useTranslations } from "next-intl";
import { memo, useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { getEmployeeColor } from "@/lib/employee-colors";
import { formatHoursCompact, formatKrw } from "@/lib/formatters";

export interface EmployeeDayTotals {
  minutes: number;
  wage: number;
  hasPending: boolean;
  hasNeedsFix: boolean;
}

const plugins = [dayGridPlugin, interactionPlugin];
const dayHeaderFormat = { weekday: "short" } as const;
const pastDayClass = ["shiftly-past-day"];
const emptyDayClass: string[] = [];

function prepareDayCell({ el }: DayCellMountArg) {
  // Let the gridcell derive its name from all visible content and let the day button announce the date.
  el.removeAttribute("aria-labelledby");
  el.querySelector("[data-navlink]")?.removeAttribute("title");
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
    () => new Intl.DateTimeFormat(locale, { dateStyle: "full", timeZone: "UTC" }),
    [locale],
  );

  useLayoutEffect(() => {
    const api = calendarRef.current?.getApi();
    if (api && api.getDate().toISOString().slice(0, 7) !== monthDate.slice(0, 7)) {
      api.gotoDate(monthDate);
    }
  }, [monthDate]);

  useLayoutEffect(onReady, [onReady]);

  const dayClasses = useCallback(
    ({ date }: DayCellContentArg) => {
      const ymd = date.toISOString().slice(0, 10);
      return ymd < today && !dailyTotals.has(ymd) ? pastDayClass : emptyDayClass;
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
      const stats = dailyTotals.get(ymd);
      const isPast = ymd < today;
      return (
        <div className="flex h-full w-full min-w-0 flex-col justify-between gap-1">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-0.5">
              <span
                className={
                  arg.isToday
                    ? "inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2563EB] px-1 text-[11px] font-semibold text-white sm:text-xs"
                    : `inline-flex h-5 items-center px-0.5 text-[11px] font-semibold sm:px-1 sm:text-xs ${
                        isPast && !stats ? "text-[#64748B]" : "text-[#334155]"
                      }`
                }
              >
                {arg.dayNumberText}
              </span>
              <span className="sr-only">{dateLabels.format(arg.date)}</span>
              {stats ? (
                <span className="sr-only">
                  {tStatus(
                    stats.hasNeedsFix
                      ? "needsCorrection"
                      : stats.hasPending
                        ? "pending"
                        : "approved",
                  )}
                </span>
              ) : null}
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
            {stats ? (
              <div
                style={{ backgroundColor: empColor.bg, color: empColor.text }}
                className="w-full truncate rounded px-1 py-0.5 text-center text-[9px] leading-3 font-semibold tracking-tight tabular-nums sm:text-[11px] sm:leading-4 sm:tracking-normal"
              >
                {formatHoursCompact(stats.minutes)}
              </div>
            ) : null}
          </div>
          {stats ? (
            <div className="mt-auto w-full truncate text-center text-[9px] leading-3 font-semibold tracking-tighter text-emerald-700 tabular-nums sm:text-[10px]">
              {formatKrw(stats.wage, locale)}
            </div>
          ) : null}
        </div>
      );
    },
    [dailyTotals, dateLabels, empColor, locale, tStatus, today],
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
      dayHeaderFormat={dayHeaderFormat}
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
