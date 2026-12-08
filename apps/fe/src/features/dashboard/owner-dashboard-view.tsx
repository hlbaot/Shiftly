"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronRight, Clock, Inbox, Users, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { buildEmployeeColorMap, getEmployeeColor } from "@/lib/employee-colors";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";
import { useAuth } from "@/providers/auth-provider";
import { dashboardService } from "./dashboard.service";
import { payrollService } from "@/features/payroll/payroll.service";
import { workLogsService } from "@/features/work-logs/work-logs.service";

type EmployeeSummaryEntry = Awaited<
  ReturnType<typeof payrollService.getOwnerSummary>
>["employees"][number];

function CompactEmptyState({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-6 text-center sm:py-10">
      <div className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB] sm:mb-3 sm:h-12 sm:w-12">
        <Inbox className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
      </div>
      <p className="text-xs font-medium text-[#64748B] sm:text-sm sm:font-semibold sm:text-[#172033]">
        {title}
      </p>
    </div>
  );
}

function getEmployeeInitials(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return "?";
  const parts = trimmed.split(/\s+/);
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length >= 2 && first && last) {
    return `${first.slice(0, 1)}${last.slice(0, 1)}`.toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function OwnerDashboardView() {
  const t = useTranslations("owner.dashboard");
  const tLogs = useTranslations("owner.workLogs");
  const tEmployees = useTranslations("owner.employees");
  const locale = useLocale() as "en" | "ko";
  const { user } = useAuth();

  const currentKst = getCurrentKstYearMonth();
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selectedEmployee, setSelectedEmployee] = useState<EmployeeSummaryEntry | null>(null);

  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;
  const bounds = getMonthBoundsYmd(year, month);

  const numberFormatter = useMemo(
    () => new Intl.NumberFormat(locale === "ko" ? "ko-KR" : "en-US"),
    [locale],
  );

  const monthOptions = Array.from({ length: 12 }).map((_, idx) => {
    const d = new Date(Date.UTC(currentKst.year, currentKst.month - 1 - idx, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    return {
      value: `${y}-${String(m).padStart(2, "0")}`,
      label: formatMonthYearLabel(y, m, locale),
    };
  });

  const summaryQuery = useQuery({
    queryKey: ["dashboard", "summary"],
    queryFn: () => dashboardService.getSummary(),
  });

  const monthPayrollQuery = useQuery({
    queryKey: ["payroll", "owner-summary", year, month],
    queryFn: () => payrollService.getOwnerSummary({ year, month }),
  });

  const employeeLogsQuery = useQuery({
    queryKey: [
      "dashboard",
      "employee-month-logs",
      selectedEmployee?.employee.id,
      bounds.from,
      bounds.to,
    ],
    queryFn: () =>
      workLogsService.calendar({
        from: bounds.from,
        to: bounds.to,
        employeeId: selectedEmployee!.employee.id,
      }),
    enabled: Boolean(selectedEmployee),
  });

  const summary = summaryQuery.data;
  const monthPayroll = monthPayrollQuery.data;

  const employeeColorMap = useMemo(
    () => buildEmployeeColorMap((monthPayroll?.employees ?? []).map((entry) => entry.employee.id)),
    [monthPayroll?.employees],
  );

  const sortedEmployeeEntries = useMemo(() => {
    const entries = monthPayroll?.employees ?? [];
    return [...entries].sort(
      (a, b) =>
        b.estimatedTotalBaseWage - a.estimatedTotalBaseWage ||
        b.estimatedTotalMinutes - a.estimatedTotalMinutes ||
        a.employee.fullName.localeCompare(b.employee.fullName),
    );
  }, [monthPayroll?.employees]);

  const selectedEmployeeLogs = useMemo(() => {
    const logs = employeeLogsQuery.data ?? [];
    return [...logs].sort(
      (a, b) => a.workDate.localeCompare(b.workDate) || a.startTime.localeCompare(b.startTime),
    );
  }, [employeeLogsQuery.data]);

  const isLoading = summaryQuery.isLoading || monthPayrollQuery.isLoading;

  if (summaryQuery.isError || monthPayrollQuery.isError) {
    return (
      <ErrorState
        onRetry={() => {
          void summaryQuery.refetch();
          void monthPayrollQuery.refetch();
        }}
      />
    );
  }

  const userName = user?.fullName ?? "";
  const monthLabel = formatMonthYearLabel(year, month, locale);

  return (
    <div className="space-y-4 pb-16 sm:space-y-6 sm:pb-0">
      {/* Header + Month Selector */}
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="line-clamp-1 text-lg font-semibold tracking-tight text-[#172033] sm:text-2xl">
            <span className="min-[380px]:hidden">{t("welcomeShort", { name: userName })}</span>
            <span className="hidden min-[380px]:inline">{t("welcome", { name: userName })}</span>
          </h1>
          <p className="mt-0.5 hidden truncate text-xs text-[#64748B] min-[480px]:block sm:mt-1 sm:whitespace-normal sm:text-sm">
            {t("subtitle")}
          </p>
        </div>

        <div className="shrink-0 sm:w-48">
          <Select
            aria-label={t("selectMonth")}
            value={selectedPeriod}
            onChange={(e) => {
              setSelectedPeriod(e.target.value);
              setSelectedEmployee(null);
            }}
            className="h-9 min-h-0 w-auto rounded-full px-3 py-1 text-sm font-medium sm:h-auto sm:min-h-[44px] sm:w-full sm:rounded-lg sm:py-2 sm:font-normal"
          >
            {monthOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>
        </div>
      </div>

      {/* KPI Section */}
      {isLoading || !summary || !monthPayroll ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
          <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-3.5 sm:col-span-1 sm:rounded-2xl sm:p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-2.5 h-7 w-32 sm:mt-3" />
            <Skeleton className="mt-1.5 h-3 w-20" />
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 sm:rounded-2xl sm:p-5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="mt-2.5 h-6 w-16 sm:mt-3 sm:h-7" />
          </div>
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-3 sm:rounded-2xl sm:p-5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="mt-2.5 h-6 w-20 sm:mt-3 sm:h-7" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4">
          {/* Active Employees */}
          <Card className="rounded-xl p-3 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-start justify-between gap-1.5 sm:items-center">
              <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                {t("activeEmployees")}
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#DBEAFE] text-[#2563EB] sm:h-9 sm:w-9 sm:rounded-xl">
                <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums text-[#172033] sm:mt-3 sm:text-2xl sm:font-bold">
              {numberFormatter.format(summary.activeEmployeesCount)}
            </p>
          </Card>

          {/* Total Working Hours */}
          <Card className="rounded-xl p-3 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-start justify-between gap-1.5 sm:items-center">
              <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                {t("totalHours")}
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#166534] sm:h-9 sm:w-9 sm:rounded-xl">
                <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 whitespace-nowrap text-xl font-semibold tabular-nums text-[#172033] sm:mt-3 sm:text-2xl sm:font-bold">
              {formatDurationMinutes(monthPayroll.estimatedTotalMinutes, locale)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B] sm:mt-1 sm:text-xs">{monthLabel}</p>
          </Card>

          {/* Estimated Payroll */}
          <Card className="order-first col-span-2 rounded-xl p-3.5 shadow-none sm:order-none sm:col-span-1 sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                {t("estimatedPayroll")}
              </span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#DBEAFE] text-[#2563EB] sm:h-9 sm:w-9 sm:rounded-xl">
                <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 whitespace-nowrap text-2xl font-bold tabular-nums text-[#172033] sm:mt-3">
              {formatKrw(monthPayroll.estimatedTotalBaseWage, locale)}
            </p>
            <p className="mt-0.5 text-[11px] text-[#64748B] sm:mt-1 sm:text-xs">{monthLabel}</p>
          </Card>
        </div>
      )}

      {/* Monthly Employee Hours & Pay Table */}
      <Card className="overflow-hidden rounded-xl p-0 shadow-none sm:rounded-2xl sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
        {monthPayrollQuery.isLoading ? (
          <div className="p-4 sm:p-5">
            <TableSkeleton rows={4} />
          </div>
        ) : sortedEmployeeEntries.length === 0 ? (
          <div className="p-4 sm:p-5">
            <CompactEmptyState title={t("noRecords")} />
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">{tLogs("employee")}</th>
                    <th className="px-5 py-3">{t("totalHours")}</th>
                    <th className="px-5 py-3 text-right">{t("estimatedPayroll")}</th>
                    <th className="w-10 px-3 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {sortedEmployeeEntries.map((entry) => {
                    const color =
                      employeeColorMap.get(entry.employee.id) ??
                      getEmployeeColor(entry.employee.id);
                    return (
                      <tr
                        key={entry.employee.id}
                        onClick={() => setSelectedEmployee(entry)}
                        className="cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                      >
                        <td className="px-5 py-3.5">
                          <div className="flex items-center gap-3">
                            <span
                              style={{ backgroundColor: color.bg, color: color.text }}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                            >
                              {getEmployeeInitials(entry.employee.fullName)}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-[#172033]">
                                {entry.employee.fullName}
                              </p>
                              <p className="truncate text-xs text-[#64748B]">
                                @{entry.employee.username}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-3.5 tabular-nums text-[#334155]">
                          <span className="font-medium">
                            {formatDurationMinutes(entry.estimatedTotalMinutes, locale)}
                          </span>
                          <span className="ml-2 text-xs text-[#64748B]">
                            ({entry.totalWorkingDays}d)
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums text-[#059669]">
                          {formatKrw(entry.estimatedTotalBaseWage, locale)}
                        </td>
                        <td className="px-3 py-3.5 text-right text-[#94A3B8]">
                          <ChevronRight className="inline h-4 w-4" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile list */}
            <div className="divide-y divide-[#F1F5F9] sm:hidden">
              {sortedEmployeeEntries.map((entry) => {
                const color =
                  employeeColorMap.get(entry.employee.id) ?? getEmployeeColor(entry.employee.id);
                return (
                  <button
                    key={entry.employee.id}
                    type="button"
                    onClick={() => setSelectedEmployee(entry)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-[#F8FAFC]"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        style={{ backgroundColor: color.bg, color: color.text }}
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                      >
                        {getEmployeeInitials(entry.employee.fullName)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#172033]">
                          {entry.employee.fullName}
                        </p>
                        <p className="text-xs tabular-nums text-[#64748B]">
                          {formatDurationMinutes(entry.estimatedTotalMinutes, locale)} ·{" "}
                          {entry.totalWorkingDays}d
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="text-sm font-semibold tabular-nums text-[#059669]">
                        {formatKrw(entry.estimatedTotalBaseWage, locale)}
                      </span>
                      <ChevronRight className="h-4 w-4 text-[#94A3B8]" />
                    </div>
                  </button>
                );
              })}
            </div>
          </>
        )}
      </Card>

      {/* Employee Monthly Detail Modal */}
      <Dialog
        open={Boolean(selectedEmployee)}
        onClose={() => setSelectedEmployee(null)}
        title={selectedEmployee ? selectedEmployee.employee.fullName : ""}
        description={monthLabel}
        variant="sheet"
        maxWidthClass="max-w-lg"
      >
        {selectedEmployee ? (
          <div className="space-y-4">
            {/* Employee Name + Hourly Wage + Totals */}
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#172033]">
                    {selectedEmployee.employee.fullName}
                  </span>
                  {selectedEmployee.employee.hourlyWage ? (
                    <Badge variant="blue">
                      {tEmployees("hourlyWage")}:{" "}
                      {formatKrw(selectedEmployee.employee.hourlyWage, locale)}
                    </Badge>
                  ) : null}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3 border-t border-[#E2E8F0] pt-3">
                <div>
                  <p className="text-xs text-[#64748B]">{t("totalHours")}</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[#172033]">
                    {formatDurationMinutes(selectedEmployee.estimatedTotalMinutes, locale)}
                    <span className="ml-1.5 text-xs font-medium text-[#64748B]">
                      ({selectedEmployee.totalWorkingDays}d)
                    </span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#64748B]">{t("estimatedPayroll")}</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums text-[#059669]">
                    {formatKrw(selectedEmployee.estimatedTotalBaseWage, locale)}
                  </p>
                </div>
              </div>
            </div>

            {/* Work Days List */}
            {employeeLogsQuery.isLoading ? (
              <TableSkeleton rows={4} />
            ) : employeeLogsQuery.isError ? (
              <ErrorState onRetry={() => void employeeLogsQuery.refetch()} />
            ) : selectedEmployeeLogs.length === 0 ? (
              <CompactEmptyState title={t("noRecords")} />
            ) : (
              <div className="max-h-[50vh] divide-y divide-[#E2E8F0] overflow-y-auto pr-1">
                {selectedEmployeeLogs.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-center justify-between gap-3 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold tabular-nums text-[#172033]">{log.workDate}</p>
                      <p className="text-xs tabular-nums text-[#64748B]">
                        {log.startTime} – {log.endTime}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-semibold tabular-nums text-[#059669]">
                        {formatKrw(log.estimatedBaseWage, locale)}
                      </p>
                      <p className="text-xs tabular-nums text-[#64748B]">
                        {formatDurationMinutes(log.workingMinutes, locale)}
                      </p>
                    </div>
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
