"use client";

import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import type { EventClickArg, EventContentArg } from "@fullcalendar/core";
import koLocale from "@fullcalendar/core/locales/ko";
import { useQuery } from "@tanstack/react-query";
import { Clock } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarLoadingIndicator } from "@/components/common/calendar-loading-indicator";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import {
  buildEmployeeColorMap,
  type EmployeeCalendarColor,
  getEmployeeColor,
} from "@/lib/employee-colors";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatUtcYmd, getCurrentKstDateStr } from "@/lib/kst";
import { employeesService } from "@/features/employees/employees.service";
import { calendarQueryOptions } from "@/features/work-logs/calendar-query";
import { useCalendarRecordsWithOverlay } from "@/features/work-logs/work-logs-store";
import type { WorkLogRecord } from "@/types/api.types";

function getCalendarMonthRange(month: string) {
  const firstDay = new Date(`${month}-01T00:00:00Z`);
  const gridStart = 1 - firstDay.getUTCDay();
  const year = firstDay.getUTCFullYear();
  const monthIndex = firstDay.getUTCMonth();
  return {
    // The fixed six-week grid starts on Sunday. Include the preceding day for overnight shifts.
    from: formatUtcYmd(new Date(Date.UTC(year, monthIndex, gridStart - 1))),
    to: formatUtcYmd(new Date(Date.UTC(year, monthIndex, gridStart + 41))),
  };
}

export function OwnerCalendarView() {
  const t = useTranslations("owner.calendar");
  const tLogs = useTranslations("owner.workLogs");
  const locale = useLocale() as "en" | "ko";

  const calendarRef = useRef<FullCalendar | null>(null);
  const today = getCurrentKstDateStr();
  const [isMobile, setIsMobile] = useState(false);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [employeeId, setEmployeeId] = useState<string>("");
  const [selectedRecord, setSelectedRecord] = useState<WorkLogRecord | null>(null);
  const [agendaDate, setAgendaDate] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const media = window.matchMedia("(max-width: 640px)");

    const syncResponsiveCalendar = (matches: boolean) => {
      setIsMobile(matches);
      queueMicrotask(() => {
        if (cancelled) return;
        const api = calendarRef.current?.getApi();
        if (!api) return;
        api.setOption("dayHeaderFormat", matches ? { weekday: "narrow" } : { weekday: "short" });
        api.setOption("dayMaxEvents", matches ? 2 : false);
        api.setOption("headerToolbar", {
          left: "prev,next today",
          center: "title",
          right: matches ? "dayGridMonth,timeGridDay" : "dayGridMonth,timeGridWeek",
        });
        if (matches && api.view.type === "timeGridWeek") {
          api.changeView("timeGridDay");
        } else if (!matches && api.view.type === "timeGridDay") {
          api.changeView("timeGridWeek");
        }
      });
    };

    syncResponsiveCalendar(media.matches);
    const onChange = (event: MediaQueryListEvent) => syncResponsiveCalendar(event.matches);
    media.addEventListener("change", onChange);
    return () => {
      cancelled = true;
      media.removeEventListener("change", onChange);
    };
  }, []);

  const employeesQuery = useQuery({
    queryKey: ["employees", "filter-list"],
    queryFn: () => employeesService.listForFilter(),
    staleTime: 30_000,
  });

  const calendarRange = getCalendarMonthRange(month);
  const calendarQuery = useQuery(calendarQueryOptions("owner", calendarRange));

  const allLogs = useCalendarRecordsWithOverlay(calendarQuery.data, calendarRange);

  const employeeColorMap = useMemo(() => {
    const ids: string[] = [];
    for (const emp of employeesQuery.data ?? []) ids.push(emp.id);
    for (const log of allLogs) ids.push(log.userId);
    return buildEmployeeColorMap(ids);
  }, [employeesQuery.data, allLogs]);

  const legendEmployees = useMemo(() => {
    const seen = new Map<string, string>();
    for (const emp of employeesQuery.data ?? []) {
      seen.set(emp.id, emp.fullName);
    }
    for (const log of allLogs) {
      if (!seen.has(log.userId)) {
        seen.set(log.userId, log.employee?.fullName ?? log.userId);
      }
    }
    return [...seen.entries()].map(([id, fullName]) => ({
      id,
      fullName,
      color: employeeColorMap.get(id) ?? getEmployeeColor(id),
    }));
  }, [employeesQuery.data, allLogs, employeeColorMap]);

  const records = useMemo(() => {
    return employeeId ? allLogs.filter((log) => log.userId === employeeId) : allLogs;
  }, [allLogs, employeeId]);

  const events = useMemo(
    () =>
      records.map((log) => {
        const color = employeeColorMap.get(log.userId) ?? getEmployeeColor(log.userId);
        return {
          id: log.id,
          title: log.employee?.fullName ?? "",
          start: log.startAt,
          end: log.endAt,
          backgroundColor: "transparent",
          textColor: color.text,
          borderColor: "transparent",
          extendedProps: { log, color },
        };
      }),
    [records, employeeColorMap],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <div className="hidden w-56 sm:block">
            <Select
              aria-label={t("filterEmployee")}
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              <option value="">{t("allEmployees")}</option>
              {employeesQuery.data?.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {emp.fullName} (@{emp.username})
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {legendEmployees.length > 0 ? (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible sm:pb-0">
          <button
            type="button"
            onClick={() => setEmployeeId("")}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              employeeId === ""
                ? "border-[#172033] bg-[#172033] text-white"
                : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-[#F8FAFC]"
            }`}
          >
            {t("allEmployees")}
          </button>
          {legendEmployees.map((emp) => {
            const selected = employeeId === emp.id;
            return (
              <button
                key={emp.id}
                type="button"
                onClick={() => setEmployeeId(selected ? "" : emp.id)}
                style={
                  selected
                    ? {
                        backgroundColor: emp.color.bg,
                        borderColor: emp.color.dot,
                        color: emp.color.text,
                      }
                    : undefined
                }
                className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  selected
                    ? ""
                    : "border-[#E2E8F0] bg-white text-[#334155] hover:bg-[#F8FAFC]"
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: emp.color.dot }}
                />
                <span className="max-w-[120px] truncate">{emp.fullName}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <Card
        className="shiftly-fc relative w-full overflow-hidden px-3 py-3 sm:p-5"
        aria-busy={calendarQuery.isFetching}
      >
        <CalendarLoadingIndicator fetching={calendarQuery.isFetching} />
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="dayGridMonth"
          initialDate={today}
          firstDay={0}
          timeZone="Asia/Seoul"
          locale={locale === "ko" ? koLocale : "en"}
          headerToolbar={{
            left: "prev,next today",
            center: "title",
            right: isMobile ? "dayGridMonth,timeGridDay" : "dayGridMonth,timeGridWeek",
          }}
          dayHeaderFormat={isMobile ? { weekday: "narrow" } : { weekday: "short" }}
          buttonText={{
            month: t("monthView"),
            week: t("weekView"),
            day: t("weekView"),
          }}
          editable={false}
          selectable={false}
          dayMaxEvents={isMobile ? 2 : false}
          moreLinkClick="popover"
          eventDisplay="block"
          displayEventTime={false}
          nextDayThreshold="09:00:00"
          events={events}
          eventContent={(arg: EventContentArg) => {
            const log = arg.event.extendedProps.log as WorkLogRecord | undefined;
            const color = arg.event.extendedProps.color as EmployeeCalendarColor | undefined;
            if (!log || !color) return null;
            const durationText = formatDurationMinutes(log.workingMinutes, locale);
            const compactMobileMonth = isMobile && arg.view.type === "dayGridMonth";

            if (compactMobileMonth) {
              return (
                <div
                  style={{
                    backgroundColor: color.bg,
                    borderColor: color.border,
                    color: color.text,
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-1 overflow-hidden rounded border px-1 py-0.5 text-left"
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <span
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color.dot }}
                    />
                    <span className="truncate text-[10px] font-semibold leading-tight">
                      {log.employee?.fullName ?? log.userId}
                    </span>
                  </div>
                  <span className="shrink-0 text-[9px] font-medium tabular-nums opacity-85">
                    {durationText}
                  </span>
                </div>
              );
            }

            return (
              <div
                style={{
                  backgroundColor: color.bg,
                  borderColor: color.border,
                  color: color.text,
                }}
                className="w-full cursor-pointer overflow-hidden rounded-lg border px-2 py-1.5 text-left transition-opacity hover:opacity-90"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[11px] font-semibold leading-tight">
                    {log.employee?.fullName ?? log.userId}
                  </span>
                  <span
                    style={{ color: color.subtext }}
                    className="shrink-0 whitespace-nowrap text-[10px] font-semibold tabular-nums"
                  >
                    {durationText}
                  </span>
                </div>
                <div
                  style={{ color: color.subtext }}
                  className="mt-0.5 flex items-center gap-1 truncate text-[10px] font-medium tabular-nums"
                >
                  <Clock className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">
                    {log.startTime} - {log.endTime}
                  </span>
                </div>
              </div>
            );
          }}
          datesSet={(info) => {
            const anchor = formatUtcYmd(info.view.calendar.getDate());
            setMonth(anchor.slice(0, 7));
          }}
          dateClick={(arg: DateClickArg) => {
            if (!isMobile) return;
            setAgendaDate(arg.dateStr.slice(0, 10));
          }}
          eventClick={(arg: EventClickArg) => {
            const log = arg.event.extendedProps.log as WorkLogRecord | undefined;
            if (log) setSelectedRecord(log);
          }}
          height="auto"
        />
      </Card>
      {calendarQuery.isError ? <ErrorState onRetry={() => void calendarQuery.refetch()} /> : null}

      {/* Mobile Day Agenda Sheet (opens when tapping a day cell on mobile) */}
      <Dialog
        open={Boolean(agendaDate)}
        onClose={() => setAgendaDate(null)}
        title={agendaDate ? t("selectedDayTitle", { date: agendaDate }) : t("title")}
        variant="sheet"
      >
        {(() => {
          const dayLogs = agendaDate ? records.filter((r) => r.workDate === agendaDate) : [];
          if (dayLogs.length === 0) {
            return <EmptyState title={t("noDayRecords")} />;
          }
          return (
            <div className="divide-y divide-[#E2E8F0]">
              {dayLogs.map((log) => {
                const color = employeeColorMap.get(log.userId) ?? getEmployeeColor(log.userId);
                return (
                  <button
                    key={log.id}
                    type="button"
                    onClick={() => {
                      setAgendaDate(null);
                      setSelectedRecord(log);
                    }}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 py-2.5 text-left hover:bg-[#F8FAFC] cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-8 w-1 shrink-0 rounded-full"
                        style={{ backgroundColor: color.dot }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#172033]">
                          {log.employee?.fullName ?? log.userId}
                        </p>
                        <p className="text-xs text-[#64748B]">
                          {log.startTime} – {log.endTime} ·{" "}
                          {formatDurationMinutes(log.workingMinutes, locale)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-0.5">
                      <span className="text-xs font-semibold tabular-nums text-[#059669]">
                        {formatKrw(log.estimatedBaseWage, locale)}
                      </span>
                      <span className="text-[11px] tabular-nums text-[#64748B]">
                        {formatDurationMinutes(log.workingMinutes, locale)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          );
        })()}
      </Dialog>

      {/* Record Detail Dialog */}
      <Dialog
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
        title={selectedRecord?.employee?.fullName ?? tLogs("title")}
        variant="sheet"
      >
        {selectedRecord ? (
          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-[#64748B]">{tLogs("date")}</span>
              <span className="font-medium text-[#172033]">{selectedRecord.workDate}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">{tLogs("timeRange")}</span>
              <span className="font-medium text-[#172033]">
                {selectedRecord.startTime} – {selectedRecord.endTime}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">{tLogs("duration")}</span>
              <span className="font-medium text-[#172033]">
                {formatDurationMinutes(selectedRecord.workingMinutes, locale)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">{tLogs("rate")}</span>
              <span className="font-medium text-[#172033]">
                {formatKrw(selectedRecord.hourlyWageSnapshot, locale)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">{tLogs("estimatedWage")}</span>
              <span className="font-semibold text-[#059669]">
                {formatKrw(selectedRecord.estimatedBaseWage, locale)}
              </span>
            </div>
            {selectedRecord.employeeNote ? (
              <div className="rounded-xl bg-[#F4F6FA] p-3">
                <p className="text-xs font-medium text-[#64748B]">{tLogs("employeeNote")}</p>
                <p className="mt-1 text-sm text-[#172033]">{selectedRecord.employeeNote}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
