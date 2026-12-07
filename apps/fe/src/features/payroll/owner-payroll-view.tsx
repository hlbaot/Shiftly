"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronRight, Clock, Inbox, Users, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";
import { payrollService } from "./payroll.service";
import { workLogsService } from "@/features/work-logs/work-logs.service";

export function OwnerPayrollView() {
  const t = useTranslations("owner.payroll");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";

  const currentKst = getCurrentKstYearMonth();
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;
  const selectedPeriodLabel = formatMonthYearLabel(year, month, locale);
  const monthBounds = getMonthBoundsYmd(year, month);

  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string | null>(null);

  const monthOptions = Array.from({ length: 18 }).map((_, idx) => {
    const d = new Date(Date.UTC(currentKst.year, currentKst.month - 1 - idx, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    return {
      value: `${y}-${String(m).padStart(2, "0")}`,
      label: formatMonthYearLabel(y, m, locale),
    };
  });

  const summaryQuery = useQuery({
    queryKey: ["payroll", "owner-summary", year, month],
    queryFn: ({ signal }) => payrollService.getOwnerSummary({ year, month }, signal),
  });

  const historyQuery = useQuery({
    queryKey: ["payroll", "monthly-history"],
    queryFn: ({ signal }) => payrollService.getMonthlyHistory(signal),
  });

  const selectedEmployeeLogsQuery = useQuery({
    queryKey: ["payroll", "employee-shifts", selectedEmployeeId, monthBounds.from, monthBounds.to],
    queryFn: ({ signal }) =>
      workLogsService.calendar(
        {
          from: monthBounds.from,
          to: monthBounds.to,
          employeeId: selectedEmployeeId!,
        },
        signal,
      ),
    enabled: Boolean(selectedEmployeeId),
  });

  const summary = summaryQuery.data;
  const history = historyQuery.data ?? [];
  const selectedEntry = summary?.employees.find((e) => e.employee.id === selectedEmployeeId) ?? null;

  return (
    <div className="space-y-4 pb-12 sm:space-y-6 sm:pb-0">
      {/* Header + Month Picker */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold tracking-tight text-[#172033] sm:text-2xl">
            {t("title")}
          </h1>
          <p className="mt-0.5 hidden text-sm text-[#64748B] sm:block">{t("subtitle")}</p>
        </div>
        <div className="w-44 shrink-0">
          <Select
            aria-label={selectedPeriodLabel}
            value={selectedPeriod}
            onChange={(e) => setSelectedPeriod(e.target.value)}
            className="h-10 min-h-[40px] rounded-xl sm:min-h-[44px] sm:rounded-lg"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* Selected Month KPI Totals */}
      {summaryQuery.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : summaryQuery.isError ? (
        <ErrorState onRetry={() => void summaryQuery.refetch()} />
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
            <Card className="col-span-2 rounded-xl p-3.5 shadow-none sm:col-span-1 sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                  {t("totalBaseWage")}
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 whitespace-nowrap text-2xl font-bold tabular-nums text-[#059669] sm:mt-3">
                {formatKrw(summary.estimatedTotalBaseWage, locale)}
              </p>
              <p className="mt-0.5 text-[11px] text-[#64748B] sm:text-xs">{selectedPeriodLabel}</p>
            </Card>

            <Card className="rounded-xl p-3 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                  {t("workingHoursShort")}
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
                  <Clock className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033] sm:mt-3 sm:text-2xl">
                {formatDurationMinutes(summary.estimatedTotalMinutes, locale)}
              </p>
            </Card>

            <Card className="rounded-xl p-3 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                  {t("employee")}
                </span>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F5F3FF] text-[#7C3AED]">
                  <Users className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033] sm:mt-3 sm:text-2xl">
                {t("employeeCount", { count: summary.employees.length })}
              </p>
            </Card>
          </div>

          {/* Per-Employee Monthly Pay List */}
          <Card className="overflow-hidden rounded-xl p-0 shadow-none sm:rounded-2xl sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3 sm:px-5 sm:py-3.5">
              <h2 className="text-sm font-semibold text-[#172033] sm:text-base">
                {selectedPeriodLabel}
              </h2>
              <span className="text-xs text-[#64748B]">
                {t("employeeCount", { count: summary.employees.length })}
              </span>
            </div>

            {summary.employees.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Inbox className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
                <p className="mt-2 text-sm text-[#64748B]">{t("emptyEmployeesDesc")}</p>
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {summary.employees.map((entry) => (
                  <button
                    key={entry.employee.id}
                    type="button"
                    onClick={() => setSelectedEmployeeId(entry.employee.id)}
                    className="flex min-h-[64px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC] sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-[#172033]">
                        {entry.employee.fullName}
                      </p>
                      <p className="mt-0.5 truncate text-xs tabular-nums text-[#64748B]">
                        {formatDurationMinutes(entry.estimatedTotalMinutes, locale)} ·{" "}
                        {t("daysShort", { count: entry.totalWorkingDays })}
                        {entry.employee.hourlyWage != null
                          ? ` · ${formatKrw(entry.employee.hourlyWage, locale)}/h`
                          : ""}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="whitespace-nowrap text-base font-bold tabular-nums text-[#059669]">
                        {formatKrw(entry.estimatedTotalBaseWage, locale)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}

      {/* Automatic Monthly History — preserved automatically across months */}
      <Card className="overflow-hidden rounded-xl p-0 shadow-none sm:rounded-2xl sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3 sm:px-5 sm:py-3.5">
          <h2 className="text-sm font-semibold text-[#172033] sm:text-base">{t("history")}</h2>
        </div>

        {historyQuery.isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={3} />
          </div>
        ) : history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CalendarDays className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
            <p className="mt-2 text-sm text-[#64748B]">{tCommon("noData")}</p>
          </div>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {history.map((item) => {
              const key = `${item.year}-${String(item.month).padStart(2, "0")}`;
              const isSelected = key === selectedPeriod;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSelectedPeriod(key)}
                  className={`flex min-h-[60px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors sm:px-5 ${
                    isSelected ? "bg-[#EFF6FF]/60" : "hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#172033]">
                      {formatMonthYearLabel(item.year, item.month, locale)}
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-[#64748B]">
                      {formatDurationMinutes(item.totalWorkingMinutes, locale)} ·{" "}
                      {t("employeeCount", { count: item.employeeCount })}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="whitespace-nowrap text-sm font-bold tabular-nums text-[#172033] sm:text-base">
                      {formatKrw(item.totalBaseWage, locale)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#94A3B8]" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Employee Monthly Shift Breakdown Sheet */}
      <Dialog
        open={Boolean(selectedEmployeeId && selectedEntry)}
        onClose={() => setSelectedEmployeeId(null)}
        title={selectedEntry ? `${selectedEntry.employee.fullName} · ${selectedPeriodLabel}` : ""}
        variant="sheet"
      >
        {selectedEntry ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-sm">
              <div>
                <p className="text-xs text-[#64748B]">{t("totalBaseWage")}</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#059669]">
                  {formatKrw(selectedEntry.estimatedTotalBaseWage, locale)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-[#64748B]">{t("workingHoursShort")}</p>
                <p className="mt-0.5 text-base font-semibold tabular-nums text-[#172033]">
                  {formatDurationMinutes(selectedEntry.estimatedTotalMinutes, locale)}
                </p>
              </div>
            </div>

            {selectedEmployeeLogsQuery.isLoading ? (
              <TableSkeleton rows={3} />
            ) : (selectedEmployeeLogsQuery.data?.length ?? 0) === 0 ? (
              <p className="py-4 text-center text-sm text-[#64748B]">
                {t("noWorkLogsForEmployee")}
              </p>
            ) : (
              <div className="divide-y divide-[#F1F5F9] rounded-xl border border-[#E2E8F0]">
                {selectedEmployeeLogsQuery.data?.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-medium tabular-nums text-[#172033]">{log.workDate}</p>
                      <p className="text-xs tabular-nums text-[#64748B]">
                        {log.startTime} – {log.endTime} ·{" "}
                        {formatDurationMinutes(log.workingMinutes, locale)}
                      </p>
                    </div>
                    <span className="shrink-0 font-semibold tabular-nums text-[#059669]">
                      {formatKrw(log.estimatedBaseWage, locale)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
