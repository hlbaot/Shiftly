"use client";

import dynamic from "next/dynamic";
import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/common/confirm-dialog";
import { CalendarLoadingIndicator } from "@/components/common/calendar-loading-indicator";
import { ErrorState } from "@/components/common/error-state";
import { WorkLogStatusBadge } from "@/components/common/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { getTranslatedErrorMessage } from "@/lib/error-helper";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import {
  formatMonthYearLabel,
  formatYmdDisplay,
  getCurrentKstDateStr,
  getCurrentKstYearMonth,
  getMonthBoundsYmd,
} from "@/lib/kst";
import { payrollService } from "@/features/payroll/payroll.service";
import { useAuth } from "@/providers/auth-provider";
import { calendarQueryOptions } from "./calendar-query";
import { workLogsService } from "./work-logs.service";
import type { WorkLogRecord } from "@/types/api.types";
import { invalidateWorkLogs } from "./invalidate-work-logs";
import { useCalendarRecordsWithOverlay, useWorkLogsStore } from "./work-logs-store";
import type { EmployeeDayTotals } from "./employee-calendar";
import { EmployeeCalendarPlaceholder } from "./employee-work-placeholder";
import { EmployeeWorkSummary } from "./employee-work-summary";

const EmployeeCalendar = dynamic(
  () => import("./employee-calendar").then((module) => module.EmployeeCalendar),
  { ssr: false },
);
const WorkRecordFormDialog = dynamic(() =>
  import("./work-record-form-dialog").then((module) => module.WorkRecordFormDialog),
);

function employeeSummaryOptions(year: number, month: number) {
  return queryOptions({
    queryKey: ["payroll", "employee-summary", year, month],
    queryFn: ({ signal }) => payrollService.getEmployeeSummary({ year, month }, signal),
    staleTime: 30_000,
  });
}

export function EmployeeWorkView() {
  const t = useTranslations("employee.work");
  const tCommon = useTranslations("common");
  const tErr = useTranslations("errors");
  const locale = useLocale() as "en" | "ko";
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [calendarReady, setCalendarReady] = useState(false);
  const onCalendarReady = useCallback(() => setCalendarReady(true), []);
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 639px)");
    const sync = (matches: boolean) => setIsMobile(matches);
    sync(media.matches);
    const onChange = (event: MediaQueryListEvent) => sync(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const currentKst = getCurrentKstYearMonth();
  const today = getCurrentKstDateStr();
  const [year, setYear] = useState(currentKst.year);
  const [month, setMonth] = useState(currentKst.month);

  const [selectedDate, setSelectedDate] = useState(today);
  const [daySheetOpen, setDaySheetOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<WorkLogRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WorkLogRecord | null>(null);

  const bounds = useMemo(() => getMonthBoundsYmd(year, month), [year, month]);

  const calendarQuery = useQuery(calendarQueryOptions("employee", bounds));

  const summaryQuery = useQuery(employeeSummaryOptions(year, month));

  const monthLoaded = calendarQuery.isSuccess && summaryQuery.isSuccess;
  useEffect(() => {
    if (!monthLoaded || !calendarReady) return;

    const timer = window.setTimeout(() => {
      if (document.visibilityState !== "visible") return;
      const next = new Date(Date.UTC(year, month, 1));
      const nextYear = next.getUTCFullYear();
      const nextMonth = next.getUTCMonth() + 1;
      void queryClient.prefetchQuery(
        calendarQueryOptions("employee", getMonthBoundsYmd(nextYear, nextMonth)),
      );
      void queryClient.prefetchQuery(employeeSummaryOptions(nextYear, nextMonth));
    }, 1_500);
    return () => window.clearTimeout(timer);
  }, [calendarReady, monthLoaded, year, month, queryClient]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => workLogsService.remove(id),
    onSuccess: (_data, id) => {
      toast.success(t("deletedToast"));
      useWorkLogsStore.getState().remove(id);
      setDeleteTarget(null);
      void invalidateWorkLogs(queryClient);
    },
    onError: (error) => {
      toast.error(
        getTranslatedErrorMessage(
          error,
          (k) => tErr(k),
          (k) => tErr.has(k),
        ),
      );
    },
  });

  const records = useCalendarRecordsWithOverlay(calendarQuery.data, bounds);

  // Per-day cell display totals come strictly from API-returned shift records; monthly totals come from summaryQuery.
  const dailyTotals = useMemo(() => {
    const grouped = new Map<string, WorkLogRecord[]>();
    for (const log of records) {
      const list = grouped.get(log.workDate);
      if (list) {
        list.push(log);
      } else {
        grouped.set(log.workDate, [log]);
      }
    }

    const map = new Map<string, EmployeeDayTotals>();
    for (const [date, dayLogs] of grouped.entries()) {
      map.set(date, {
        minutes: dayLogs.reduce((sum, log) => sum + log.workingMinutes, 0),
        wage: dayLogs.reduce((sum, log) => sum + log.estimatedBaseWage, 0),
        hasPending: dayLogs.some((log) => log.status === "PENDING"),
        hasNeedsFix: dayLogs.some((log) => log.status === "CORRECTION_REQUESTED"),
      });
    }
    return map;
  }, [records]);

  const selectedDayRecords = useMemo(
    () => records.filter((r) => r.workDate === selectedDate),
    [records, selectedDate],
  );

  const navigateToMonth = (nextYear: number, nextMonth: number) => {
    setYear(nextYear);
    setMonth(nextMonth);
  };

  const handlePrevMonth = () => {
    const d = new Date(Date.UTC(year, month - 2, 1));
    navigateToMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
  };

  const handleNextMonth = () => {
    const d = new Date(Date.UTC(year, month, 1));
    navigateToMonth(d.getUTCFullYear(), d.getUTCMonth() + 1);
  };

  const handleToday = () => {
    const now = getCurrentKstYearMonth();
    navigateToMonth(now.year, now.month);
    setSelectedDate(getCurrentKstDateStr());
  };

  const monthOptions = useMemo(() => {
    const options = Array.from({ length: 18 }, (_, idx) => {
      const d = new Date(Date.UTC(currentKst.year, currentKst.month - 1 - idx, 1));
      const y = d.getUTCFullYear();
      const m = d.getUTCMonth() + 1;
      return {
        value: `${y}-${String(m).padStart(2, "0")}`,
        label: formatMonthYearLabel(y, m, locale),
      };
    });
    const value = `${year}-${String(month).padStart(2, "0")}`;
    if (!options.some((option) => option.value === value)) {
      options.push({ value, label: formatMonthYearLabel(year, month, locale) });
    }
    return options;
  }, [currentKst.year, currentKst.month, year, month, locale]);
  const monthValue = `${year}-${String(month).padStart(2, "0")}`;

  const openDay = useCallback(
    (date: string) => {
      if (date > today && !dailyTotals.has(date)) return;
      setSelectedDate(date);
      setDaySheetOpen(true);
    },
    [dailyTotals, today],
  );

  const openAddForDate = (dateStr: string) => {
    setSelectedDate(dateStr);
    setEditingRecord(null);
    setFormOpen(true);
  };

  return (
    <div className="flex h-[calc(100dvh-7.85rem-env(safe-area-inset-bottom))] flex-col overflow-hidden sm:block sm:h-auto sm:space-y-2 sm:overflow-visible">
      <h1 className="sr-only">{t("title")}</h1>
      <Card className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl p-0 shadow-none sm:block sm:flex-none sm:rounded-2xl sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
        {/* Row 1: Month header — mobile: month picker left, prev/next/Today right; desktop unchanged */}
        <div className="flex shrink-0 items-center justify-between gap-2 px-2 py-2 sm:px-4 sm:py-2.5">
          {/* Mobile header layout */}
          <div className="flex min-w-0 flex-1 items-center justify-between gap-1.5 sm:hidden">
            <div className="relative min-w-0">
              <Select
                aria-label={t("monthSelector")}
                className="h-10 min-h-[40px] w-auto cursor-pointer appearance-none rounded-lg border-transparent bg-transparent py-1 pr-6 pl-1.5 text-base font-semibold text-[#172033] hover:bg-slate-50"
                value={monthValue}
                onChange={(e) => {
                  const [y, m] = e.target.value.split("-").map(Number);
                  if (y && m) navigateToMonth(y, m);
                }}
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-1 size-4 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={handlePrevMonth}
                aria-label={tCommon("previous")}
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-10 w-10 shrink-0"
                onClick={handleNextMonth}
                aria-label={tCommon("next")}
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="ml-0.5 h-9 min-h-[40px] shrink-0 rounded-full px-2.5 text-xs font-medium"
                onClick={handleToday}
                aria-label={t("today")}
              >
                {t("today")}
              </Button>
            </div>
          </div>

          {/* Tablet & Desktop header layout (unchanged) */}
          <div className="hidden min-w-0 items-center gap-0.5 sm:flex">
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={handlePrevMonth}
              aria-label={tCommon("previous")}
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <div className="relative w-44">
              <Select
                aria-label={t("monthSelector")}
                className="min-h-9 cursor-pointer appearance-none rounded-md border-transparent py-1 pr-7 pl-2.5 text-sm font-semibold hover:bg-slate-50"
                value={monthValue}
                onChange={(e) => {
                  const [y, m] = e.target.value.split("-").map(Number);
                  if (y && m) navigateToMonth(y, m);
                }}
              >
                {monthOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
              <ChevronDown
                className="pointer-events-none absolute top-1/2 right-2 size-3.5 -translate-y-1/2 text-slate-500"
                aria-hidden="true"
              />
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={handleNextMonth}
              aria-label={tCommon("next")}
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <Button
            size="sm"
            className="hidden shrink-0 gap-1.5 sm:inline-flex"
            onClick={() => openAddForDate(selectedDate > today ? today : selectedDate)}
          >
            <Plus className="size-4" aria-hidden="true" />
            {t("addWork")}
          </Button>
        </div>

        {/* Row 2: 1-line summary bar on mobile / 2-column KPI bar on tablet & desktop */}
        <EmployeeWorkSummary
          summary={summaryQuery.data}
          loading={summaryQuery.isLoading}
          onRetry={summaryQuery.isError ? () => void summaryQuery.refetch() : undefined}
        />

        {/* Calendar Grid */}
        <div
          className="shiftly-fc shiftly-emp-fc relative min-h-0 flex-1 px-2 pb-2 sm:h-auto sm:flex-none sm:px-4 sm:pb-4"
          aria-busy={!calendarReady || calendarQuery.isFetching}
        >
          <CalendarLoadingIndicator fetching={calendarQuery.isFetching} />
          {!calendarReady ? <EmployeeCalendarPlaceholder year={year} month={month} /> : null}
          <EmployeeCalendar
            monthDate={`${monthValue}-01`}
            today={today}
            locale={locale}
            isMobile={isMobile}
            employeeId={user?.id ?? ""}
            dailyTotals={dailyTotals}
            onDayClick={openDay}
            onReady={onCalendarReady}
          />
        </div>
      </Card>
      {calendarQuery.isError ? <ErrorState onRetry={() => void calendarQuery.refetch()} /> : null}

      {/* Floating circular Add Work button on mobile — sits above bottom nav with page bottom clearance */}
      <button
        type="button"
        onClick={() => openAddForDate(selectedDate > today ? today : selectedDate)}
        aria-label={t("addWork")}
        className="fixed right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex h-13 w-13 cursor-pointer items-center justify-center rounded-full bg-[#2563EB] text-white shadow-lg transition-transform hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 active:scale-95 sm:hidden"
      >
        <Plus className="h-6 w-6" aria-hidden="true" />
      </button>

      {/* Selected Day Bottom Sheet */}
      <Dialog
        open={daySheetOpen}
        onClose={() => setDaySheetOpen(false)}
        title={t("dayRecords", { date: formatYmdDisplay(selectedDate, locale) })}
        variant="sheet"
      >
        <div className="space-y-4">
          {selectedDayRecords.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-5 text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB]">
                <Inbox className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-[#475569]">{t("noDayRecords")}</p>
              {selectedDate <= today ? (
                <Button
                  className="mt-4 w-full sm:w-auto"
                  onClick={() => {
                    setDaySheetOpen(false);
                    openAddForDate(selectedDate);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("addWork")}
                </Button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                {selectedDayRecords.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold tabular-nums text-[#172033]">
                          {log.startTime} – {log.endTime}
                        </p>
                        <p className="text-xs tabular-nums text-[#64748B]">
                          {formatDurationMinutes(log.workingMinutes, locale)} ·{" "}
                          <span className="font-semibold text-[#059669]">
                            {formatKrw(log.estimatedBaseWage, locale)}
                          </span>
                        </p>
                      </div>
                      <WorkLogStatusBadge
                        status={log.status}
                        isLocked={log.isLocked}
                        compactOnMobile
                      />
                    </div>

                    {log.employeeNote ? (
                      <p className="mt-2 text-xs text-[#64748B]">{log.employeeNote}</p>
                    ) : null}

                    {log.reviewerNote ? (
                      <div className="mt-2 rounded-lg bg-[#FEF3C7] p-2 text-xs text-[#92400E]">
                        {log.reviewerNote}
                      </div>
                    ) : null}

                    {!log.isLocked ? (
                      <div className="mt-3 flex gap-2 border-t border-[#E2E8F0] pt-2.5">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setDaySheetOpen(false);
                            setEditingRecord(log);
                            setFormOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          {tCommon("edit")}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setDeleteTarget(log)}
                          className="text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {tCommon("delete")}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              {selectedDate <= today ? (
                <Button
                  className="w-full"
                  onClick={() => {
                    setDaySheetOpen(false);
                    openAddForDate(selectedDate);
                  }}
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  {t("addWork")}
                </Button>
              ) : null}
            </>
          )}
        </div>
      </Dialog>

      {/* Add / Edit Work Form Dialog — lazy-loaded and mounted only when open */}
      {formOpen ? (
        <WorkRecordFormDialog
          open
          onClose={() => setFormOpen(false)}
          initialDate={selectedDate}
          editingRecord={editingRecord}
        />
      ) : null}

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={t("deleteConfirmTitle")}
        description={t("deleteConfirmDesc")}
        confirmLabel={tCommon("delete")}
        destructive
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
