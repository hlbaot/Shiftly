"use client";

import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin, { type DateClickArg } from "@fullcalendar/interaction";
import FullCalendar from "@fullcalendar/react";
import timeGridPlugin from "@fullcalendar/timegrid";
import type { EventClickArg, EventContentArg } from "@fullcalendar/core";
import koLocale from "@fullcalendar/core/locales/ko";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, Plus, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarLoadingIndicator } from "@/components/common/calendar-loading-indicator";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import {
  buildEmployeeColorMap,
  type EmployeeCalendarColor,
  getEmployeeColor,
} from "@/lib/employee-colors";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatUtcYmd, getCurrentKstDateStr } from "@/lib/kst";
import { notify } from "@/lib/notifications";
import { handleApiError } from "@/logs";
import { employeesService } from "@/features/employees/employees.service";
import { calendarQueryOptions } from "@/features/work-logs/calendar-query";
import { invalidateWorkLogs } from "@/features/work-logs/invalidate-work-logs";
import { workLogsService } from "@/features/work-logs/work-logs.service";
import { useCalendarRecordsWithOverlay, useWorkLogsStore } from "@/features/work-logs/work-logs-store";
import { WorkRecordFormDialog } from "@/features/work-logs/work-record-form-dialog";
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
  const tWork = useTranslations("employee.work");
  const tCommon = useTranslations("common");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const queryClient = useQueryClient();

  const calendarRef = useRef<FullCalendar | null>(null);
  const today = getCurrentKstDateStr();
  const [isMobile, setIsMobile] = useState(false);
  const [month, setMonth] = useState(() => today.slice(0, 7));
  const [calendarTitle, setCalendarTitle] = useState("");
  const [activeView, setActiveView] = useState<"dayGridMonth" | "timeGridWeek" | "timeGridDay">(
    "dayGridMonth",
  );
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => Number(today.slice(0, 4)));
  const [anchorDate, setAnchorDate] = useState(today);
  const [employeeId, setEmployeeId] = useState<string>("");
  const [agendaDate, setAgendaDate] = useState<string | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [formDate, setFormDate] = useState(today);
  const [editingRecord, setEditingRecord] = useState<WorkLogRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkLogRecord | null>(null);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => workLogsService.remove(id),
    onSuccess: (_data, id) => {
      notify.success(tWork("deletedToast"));
      useWorkLogsStore.getState().remove(id);
      setDeleteTarget(null);
      void invalidateWorkLogs(queryClient);
    },
    onError: (error) => {
      handleApiError(error, {
        translateError: (k) => tErr(k),
        hasErrorKey: (k) => tErr.has(k),
        context: "owner-calendar.delete",
      });
    },
  });

  const openAddForDate = (dateStr: string) => {
    setEditingRecord(null);
    setFormDate(dateStr > today ? today : dateStr);
    setFormOpen(true);
  };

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
        api.setOption("dayMaxEvents", 3);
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

  const events = useMemo(() => {
    if (activeView === "dayGridMonth") {
      const grouped = new Map<
        string,
        {
          workDate: string;
          userId: string;
          name: string;
          totalMinutes: number;
          logs: WorkLogRecord[];
        }
      >();

      for (const log of records) {
        const key = `${log.workDate}:${log.userId}`;
        const existing = grouped.get(key);
        if (existing) {
          existing.totalMinutes += log.workingMinutes;
          existing.logs.push(log);
        } else {
          grouped.set(key, {
            workDate: log.workDate,
            userId: log.userId,
            name: log.employee?.fullName ?? log.userId,
            totalMinutes: log.workingMinutes,
            logs: [log],
          });
        }
      }

      return [...grouped.values()].map((item) => {
        const color = employeeColorMap.get(item.userId) ?? getEmployeeColor(item.userId);
        return {
          id: `${item.workDate}:${item.userId}`,
          title: item.name,
          start: item.workDate,
          allDay: true,
          backgroundColor: "transparent",
          textColor: color.text,
          borderColor: "transparent",
          extendedProps: { grouped: item, color },
        };
      });
    }

    return records.map((log) => {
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
    });
  }, [records, employeeColorMap, activeView]);

  return (
    <div className="flex h-[calc(100dvh-5rem)] flex-col gap-3 sm:block sm:h-auto sm:space-y-4">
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
        className="shiftly-fc relative -mx-4 -mb-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-none border-x-0 border-b-0 px-1.5 pb-2 pt-2.5 sm:mx-0 sm:mb-0 sm:block sm:rounded-2xl sm:border sm:p-5"
        aria-busy={calendarQuery.isFetching}
      >
        <CalendarLoadingIndicator fetching={calendarQuery.isFetching} />
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1 sm:mb-4 sm:px-0">
          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setPickerYear(Number(month.slice(0, 4)));
                setDatePickerOpen((prev) => !prev);
              }}
              aria-expanded={datePickerOpen}
              aria-label={tWork("monthSelector")}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-transparent px-2.5 text-base font-semibold tracking-tight text-[#172033] transition-colors hover:border-[#E2E8F0] hover:bg-[#F8FAFC] sm:text-lg cursor-pointer"
            >
              <CalendarDays className="h-4 w-4 text-[#2563EB]" />
              <span>{calendarTitle || month}</span>
              <ChevronDown
                className={`h-4 w-4 text-[#64748B] transition-transform ${
                  datePickerOpen ? "rotate-180" : ""
                }`}
              />
            </button>

            {datePickerOpen ? (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setDatePickerOpen(false)}
                />
                <div className="absolute left-0 z-40 mt-1.5 w-64 rounded-xl border border-[#E2E8F0] bg-white p-3 shadow-lg">
                  <div className="mb-2.5 flex items-center justify-between">
                    <button
                      type="button"
                      aria-label={tCommon("previous")}
                      onClick={() => setPickerYear((y) => y - 1)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] hover:text-[#172033] cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-semibold text-[#172033]">{pickerYear}</span>
                    <button
                      type="button"
                      aria-label={tCommon("next")}
                      onClick={() => setPickerYear((y) => y + 1)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] hover:text-[#172033] cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-4 gap-1">
                    {Array.from({ length: 12 }, (_, idx) => {
                      const m = idx + 1;
                      const ym = `${pickerYear}-${String(m).padStart(2, "0")}`;
                      const isSelected = ym === month;
                      const label = new Intl.DateTimeFormat(locale === "ko" ? "ko-KR" : "en-US", {
                        month: "short",
                        timeZone: "UTC",
                      }).format(new Date(Date.UTC(pickerYear, idx, 1)));
                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            calendarRef.current?.getApi().gotoDate(`${ym}-01`);
                            setDatePickerOpen(false);
                          }}
                          className={`h-8 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                            isSelected
                              ? "bg-[#2563EB] text-white"
                              : "text-[#334155] hover:bg-[#F1F5F9]"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="mt-2.5 border-t border-[#F1F5F9] pt-2.5">
                    <input
                      type="date"
                      value={anchorDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) return;
                        calendarRef.current?.getApi().gotoDate(val);
                        setDatePickerOpen(false);
                      }}
                      className="h-8 w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 text-xs font-medium text-[#172033] focus:border-[#2563EB] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
              </>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {(employeesQuery.data?.length ?? 0) > 0 ? (
              <button
                type="button"
                onClick={() => openAddForDate(today)}
                className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#2563EB] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{tWork("addWork")}</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => calendarRef.current?.getApi().today()}
              className="inline-flex h-8 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] hover:text-[#172033] cursor-pointer"
            >
              {tWork("today")}
            </button>

            <div className="inline-flex items-center rounded-lg bg-[#F1F5F9] p-0.5">
              <button
                type="button"
                onClick={() => calendarRef.current?.getApi().changeView("dayGridMonth")}
                className={`inline-flex h-7 items-center justify-center rounded-md px-2.5 text-xs font-medium transition-all cursor-pointer ${
                  activeView === "dayGridMonth"
                    ? "bg-white text-[#172033] shadow-xs"
                    : "text-[#64748B] hover:text-[#172033]"
                }`}
              >
                {t("monthView")}
              </button>
              <button
                type="button"
                onClick={() =>
                  calendarRef.current
                    ?.getApi()
                    .changeView(isMobile ? "timeGridDay" : "timeGridWeek")
                }
                className={`inline-flex h-7 items-center justify-center rounded-md px-2.5 text-xs font-medium transition-all cursor-pointer ${
                  activeView !== "dayGridMonth"
                    ? "bg-white text-[#172033] shadow-xs"
                    : "text-[#64748B] hover:text-[#172033]"
                }`}
              >
                {t("weekView")}
              </button>
            </div>
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <FullCalendar
            ref={calendarRef}
            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
            initialView="dayGridMonth"
            initialDate={today}
            firstDay={0}
            timeZone="Asia/Seoul"
            locale={locale === "ko" ? koLocale : "en"}
            headerToolbar={false}
            dayHeaderFormat={isMobile ? { weekday: "narrow" } : { weekday: "short" }}
            editable={false}
            selectable={false}
            dayMaxEvents={isMobile ? 3 : 3}
            moreLinkContent={(arg) => `+${arg.num}`}
            moreLinkClick={(info) => {
              setAgendaDate(formatUtcYmd(info.date));
              return "none";
            }}
            eventDisplay="block"
            displayEventTime={false}
            nextDayThreshold="09:00:00"
            events={events}
            eventContent={(arg: EventContentArg) => {
              const color = arg.event.extendedProps.color as EmployeeCalendarColor | undefined;
              if (!color) return null;
              const isMonthGrid = arg.view.type === "dayGridMonth";

              if (isMonthGrid) {
                const grouped = arg.event.extendedProps.grouped as
                  | {
                      workDate: string;
                      userId: string;
                      name: string;
                      totalMinutes: number;
                      logs: WorkLogRecord[];
                    }
                  | undefined;
                if (!grouped) return null;
                const durationText = formatDurationMinutes(grouped.totalMinutes, locale);
                const shiftsTooltip = [...grouped.logs]
                  .sort((a, b) => a.startTime.localeCompare(b.startTime))
                  .map((l) => `${l.startTime}-${l.endTime}`)
                  .join(", ");
                return (
                  <div
                    title={`${grouped.name} · ${shiftsTooltip} (${durationText})`}
                    style={{
                      backgroundColor: color.bg,
                      borderColor: color.border,
                      color: color.text,
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-1 overflow-hidden rounded-md border px-1 py-0.5 text-left transition-opacity hover:opacity-85 sm:px-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-1">
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: color.dot }}
                      />
                      <span className="truncate text-[11px] font-semibold leading-tight">
                        {grouped.name}
                      </span>
                    </div>
                    <span
                      style={{ color: color.subtext }}
                      className="hidden shrink-0 whitespace-nowrap text-[10px] font-semibold tabular-nums sm:inline"
                    >
                      {durationText}
                    </span>
                  </div>
                );
              }

              const log = arg.event.extendedProps.log as WorkLogRecord | undefined;
              if (!log) return null;
              const durationText = formatDurationMinutes(log.workingMinutes, locale);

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
              setAnchorDate(anchor);
              setMonth(anchor.slice(0, 7));
              setCalendarTitle(info.view.title);
              if (
                info.view.type === "dayGridMonth" ||
                info.view.type === "timeGridWeek" ||
                info.view.type === "timeGridDay"
              ) {
                setActiveView(info.view.type);
              }
            }}
            dateClick={(arg: DateClickArg) => {
              setAgendaDate(arg.dateStr.slice(0, 10));
            }}
            eventClick={(arg: EventClickArg) => {
              const grouped = arg.event.extendedProps.grouped as
                | { workDate: string }
                | undefined;
              if (grouped) {
                setAgendaDate(grouped.workDate);
                return;
              }
              const log = arg.event.extendedProps.log as WorkLogRecord | undefined;
              if (log) setAgendaDate(log.workDate);
            }}
            height={isMobile ? "100%" : "auto"}
          />
        </div>
      </Card>
      {calendarQuery.isError ? <ErrorState onRetry={() => void calendarQuery.refetch()} /> : null}

      {/* Day Schedule Modal (opens when clicking any day cell or "+N" on desktop & mobile) */}
      <Dialog
        open={Boolean(agendaDate)}
        onClose={() => setAgendaDate(null)}
        title={agendaDate ? t("selectedDayTitle", { date: agendaDate }) : t("title")}
        variant="sheet"
        maxWidthClass="max-w-lg"
      >
        {(() => {
          const dayLogs = agendaDate
            ? [...records.filter((r) => r.workDate === agendaDate)].sort((a, b) =>
                a.startTime.localeCompare(b.startTime),
              )
            : [];
          const canAddOnDate =
            Boolean(agendaDate) &&
            agendaDate! <= today &&
            (employeesQuery.data?.length ?? 0) > 0;

          return (
            <div className="space-y-3">
              {dayLogs.length === 0 ? (
                <EmptyState title={t("noDayRecords")} />
              ) : (
                <div className="max-h-[55vh] divide-y divide-[#E2E8F0] overflow-y-auto pr-1">
                  {dayLogs.map((log) => {
                    const color = employeeColorMap.get(log.userId) ?? getEmployeeColor(log.userId);
                    return (
                      <div
                        key={log.id}
                        className="flex min-h-[56px] w-full items-center justify-between gap-2 px-1 py-2.5 text-left"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className="h-8 w-1 shrink-0 rounded-full"
                            style={{ backgroundColor: color.dot }}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[#172033]">
                              {log.employee?.fullName ?? log.userId}
                            </p>
                            <p className="text-xs text-[#64748B] tabular-nums">
                              {log.startTime} – {log.endTime} ·{" "}
                              {formatDurationMinutes(log.workingMinutes, locale)}
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <div className="text-right">
                            <p className="text-xs font-semibold tabular-nums text-[#059669]">
                              {formatKrw(log.estimatedBaseWage, locale)}
                            </p>
                            <p className="text-[11px] tabular-nums text-[#64748B]">
                              {formatDurationMinutes(log.workingMinutes, locale)}
                            </p>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <button
                              type="button"
                              aria-label={tCommon("edit")}
                              onClick={() => {
                                setAgendaDate(null);
                                setEditingRecord(log);
                                setFormDate(log.workDate);
                                setFormOpen(true);
                              }}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#172033] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={tCommon("delete")}
                              onClick={() => setDeleteTarget(log)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-red-500 transition-colors hover:bg-red-50 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {canAddOnDate ? (
                <Button
                  className="w-full"
                  onClick={() => {
                    const target = agendaDate!;
                    setAgendaDate(null);
                    openAddForDate(target);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {tWork("addWork")}
                </Button>
              ) : null}
            </div>
          );
        })()}
      </Dialog>

      {/* Add / Edit Work Record Dialog (Owner Mode) */}
      {formOpen ? (
        <WorkRecordFormDialog
          open
          onClose={() => {
            setFormOpen(false);
            setEditingRecord(null);
          }}
          initialDate={formDate}
          editingRecord={editingRecord}
          employeeOptions={(employeesQuery.data ?? [])
            .filter((emp) => emp.isActive)
            .map((emp) => ({ id: emp.id, fullName: emp.fullName }))}
          defaultEmployeeId={employeeId || undefined}
        />
      ) : null}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={tWork("deleteConfirmTitle")}
        description={tWork("deleteConfirmDesc")}
        confirmLabel={tCommon("delete")}
        destructive
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
