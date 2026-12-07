"use client";

import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TableSkeleton } from "@/components/ui/skeleton";
import { payrollService } from "@/features/payroll/payroll.service";
import { calendarQueryOptions } from "@/features/work-logs/calendar-query";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";

export function EmployeeWorkHistory({ employeeId }: { employeeId: string }) {
  const t = useTranslations("owner.employees");
  const tLogs = useTranslations("owner.workLogs");
  const tPayroll = useTranslations("owner.payroll");
  const tSalary = useTranslations("employee.salary");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";
  const current = getCurrentKstYearMonth();
  const [period, setPeriod] = useState(getCurrentKstYearMonth);
  const { year, month } = period;

  const changeMonth = (offset: number) => {
    const date = new Date(Date.UTC(year, month - 1 + offset, 1));
    setPeriod({ year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 });
  };

  const logs = useQuery(
    calendarQueryOptions("owner", { ...getMonthBoundsYmd(year, month), employeeId }),
  );
  const payroll = useQuery({
    queryKey: ["payroll", "owner-summary", year, month],
    queryFn: ({ signal }) => payrollService.getOwnerSummary({ year, month }, signal),
  });

  const summary = payroll.data?.employees.find((entry) => entry.employee.id === employeeId);
  const latestMonth = year * 12 + month >= current.year * 12 + current.month;
  const oldestMonth = year === 2020 && month === 1;

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[#172033]">{t("workHistory")}</h2>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label={tCommon("previous")}
            disabled={oldestMonth}
            onClick={() => changeMonth(-1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span aria-live="polite" className="min-w-28 text-center text-sm font-medium">
            {formatMonthYearLabel(year, month, locale)}
          </span>
          <Button
            variant="outline"
            size="sm"
            aria-label={tCommon("next")}
            disabled={latestMonth}
            onClick={() => changeMonth(1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {payroll.isPending ? (
        <p role="status" className="mb-4 text-sm text-slate-500">
          {tCommon("loading")}
        </p>
      ) : payroll.isError ? (
        <div className="mb-4">
          <ErrorState onRetry={() => void payroll.refetch()} />
        </div>
      ) : (
        <dl className="mb-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-slate-600">{tPayroll("workingDays")}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">
              {summary?.totalWorkingDays ?? 0}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-slate-600">{tPayroll("totalHours")}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">
              {formatDurationMinutes(summary?.estimatedTotalMinutes ?? 0, locale)}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-xs text-slate-600">{tSalary("estimatedWage")}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums text-[#059669]">
              {formatKrw(summary?.estimatedTotalBaseWage ?? 0, locale)}
            </dd>
          </div>
        </dl>
      )}

      {logs.isPending ? (
        <TableSkeleton rows={3} />
      ) : logs.isError ? (
        <ErrorState onRetry={() => void logs.refetch()} />
      ) : logs.data.length === 0 ? (
        <EmptyState title={t("noWorkHistory")} />
      ) : (
        <div
          tabIndex={0}
          role="region"
          aria-label={t("workHistory")}
          className="overflow-x-auto rounded-xl border border-slate-200"
        >
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th scope="col" className="p-3">
                  {tLogs("date")}
                </th>
                <th scope="col" className="p-3">
                  {tLogs("timeRange")}
                </th>
                <th scope="col" className="p-3">
                  {tLogs("duration")}
                </th>
                <th scope="col" className="p-3">
                  {tLogs("estimatedWage")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {[...logs.data].reverse().map((log) => (
                <tr key={log.id}>
                  <td className="whitespace-nowrap p-3 font-medium tabular-nums">{log.workDate}</td>
                  <td className="whitespace-nowrap p-3 tabular-nums">
                    {log.startTime}–{log.endTime}
                    {log.endTime < log.startTime ? (
                      <span className="ms-1.5 text-xs text-slate-600">
                        {tLogs("overnightBadge")}
                      </span>
                    ) : null}
                  </td>
                  <td className="p-3 tabular-nums">
                    {formatDurationMinutes(log.workingMinutes, locale)}
                  </td>
                  <td className="whitespace-nowrap p-3 font-semibold tabular-nums text-[#059669]">
                    {formatKrw(log.estimatedBaseWage, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
