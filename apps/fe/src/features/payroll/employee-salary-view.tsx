"use client";

import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronRight, Clock, Inbox, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth } from "@/lib/kst";
import { payrollService } from "./payroll.service";

export function EmployeeSalaryView() {
  const t = useTranslations("employee.salary");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";

  const currentKst = getCurrentKstYearMonth();
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;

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
    queryKey: ["payroll", "employee-summary", year, month],
    queryFn: ({ signal }) => payrollService.getEmployeeSummary({ year, month }, signal),
  });

  const historyQuery = useQuery({
    queryKey: ["payroll", "employee-monthly-history"],
    queryFn: ({ signal }) => payrollService.getMonthlyHistory(signal),
  });

  const summary = summaryQuery.data;
  const history = historyQuery.data ?? [];

  return (
    <div className="space-y-4 pb-8 sm:space-y-6">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <div className="w-44">
            <Select
              aria-label={formatMonthYearLabel(year, month, locale)}
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
            >
              {monthOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {summaryQuery.isLoading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : summaryQuery.isError ? (
        <ErrorState onRetry={() => void summaryQuery.refetch()} />
      ) : summary ? (
        <>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4">
            <Card className="col-span-2 rounded-xl p-3.5 shadow-none sm:col-span-1 sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#64748B] sm:text-sm">
                  {t("estimatedWage")}
                </span>
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#059669]">
                  <Wallet className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-2 whitespace-nowrap text-2xl font-bold tabular-nums text-[#059669]">
                {formatKrw(summary.estimatedTotalBaseWage, locale)}
              </p>
            </Card>

            <Card className="rounded-xl p-3 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                  {t("totalHours")}
                </span>
                <Clock className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
              </div>
              <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033]">
                {formatDurationMinutes(summary.estimatedTotalMinutes, locale)}
              </p>
            </Card>

            <Card className="rounded-xl p-3 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                {t("totalDays")}
              </span>
              <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033]">
                {summary.totalWorkingDays}
              </p>
            </Card>

            <Card className="col-span-2 rounded-xl p-3 shadow-none sm:col-span-1 sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
              <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
                {t("hourlyWage")}
              </span>
              <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033]">
                {summary.employee.hourlyWage != null
                  ? formatKrw(summary.employee.hourlyWage, locale)
                  : "—"}
              </p>
            </Card>
          </div>

          {/* Daily Earnings Breakdown */}
          <Card className="overflow-hidden rounded-xl p-0 shadow-none sm:rounded-2xl sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
            <div className="border-b border-[#E2E8F0] px-4 py-3 sm:px-5">
              <h2 className="text-sm font-semibold text-[#172033] sm:text-base">
                {t("dailyBreakdown")}
              </h2>
            </div>
            {summary.dailyBreakdown.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Inbox className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
                <p className="mt-2 text-sm text-[#64748B]">{tCommon("noData")}</p>
              </div>
            ) : (
              <div className="divide-y divide-[#F1F5F9]">
                {summary.dailyBreakdown.map((day) => (
                  <div
                    key={day.workDate}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-sm sm:px-5"
                  >
                    <div>
                      <p className="font-medium tabular-nums text-[#172033]">{day.workDate}</p>
                      <p className="text-xs tabular-nums text-[#64748B]">
                        {formatDurationMinutes(day.workingMinutes, locale)}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-[#059669]">
                      {formatKrw(day.baseWage, locale)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}

      {/* Monthly History */}
      <Card className="overflow-hidden rounded-xl p-0 shadow-none sm:rounded-2xl sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
        <div className="border-b border-[#E2E8F0] px-4 py-3 sm:px-5">
          <h2 className="text-sm font-semibold text-[#172033] sm:text-base">
            {t("previousPayrolls")}
          </h2>
        </div>
        {historyQuery.isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={3} />
          </div>
        ) : history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CalendarDays className="h-8 w-8 text-[#94A3B8]" aria-hidden="true" />
            <p className="mt-2 text-sm text-[#64748B]">{t("noHistory")}</p>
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
                  className={`flex min-h-[56px] w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors sm:px-5 ${
                    isSelected ? "bg-[#EFF6FF]/60" : "hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-[#172033]">
                      {formatMonthYearLabel(item.year, item.month, locale)}
                    </p>
                    <p className="text-xs tabular-nums text-[#64748B]">
                      {formatDurationMinutes(item.totalWorkingMinutes, locale)} ·{" "}
                      {item.totalWorkingDays}d
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold tabular-nums text-[#172033]">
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
    </div>
  );
}
