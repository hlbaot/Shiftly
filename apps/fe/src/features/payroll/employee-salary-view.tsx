"use client";

import { PayrollPeriodStatus } from "@shiftly/shared";
import { useQuery } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PaginationControls } from "@/components/common/pagination-controls";
import { PageHeader } from "@/components/common/page-header";
import { PayrollStatusBadge } from "@/components/common/status-badge";
import { Card } from "@/components/ui/card";
import { Dialog } from "@/components/ui/dialog";
import { Select } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth } from "@/lib/kst";
import { payrollService } from "./payroll.service";

export function EmployeeSalaryView() {
  const t = useTranslations("employee.salary");
  const locale = useLocale() as "en" | "ko";

  const currentKst = getCurrentKstYearMonth();
  const [page, setPage] = useState(1);
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;

  const [detailId, setDetailId] = useState<string | null>(null);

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
    queryKey: ["payroll", "employee-summary", year, month],
    queryFn: () => payrollService.getEmployeeSummary({ year, month }),
  });

  const historyQuery = useQuery({
    queryKey: ["payroll", "employee-history", page],
    queryFn: () => payrollService.list({ page, limit: 24 }),
  });

  const detailQuery = useQuery({
    queryKey: ["payroll", "employee-detail", detailId],
    queryFn: () => payrollService.getById(detailId!),
    enabled: Boolean(detailId),
  });

  const summary = summaryQuery.data;

  return (
    <div className="space-y-3 sm:space-y-6">
      <PageHeader
        title={t("title")}
        description={t("subtitle")}
        actions={
          <div className="w-full sm:w-48">
            <Select
              aria-label="Select salary month"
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
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : summaryQuery.isError || !summary ? (
        <ErrorState onRetry={() => void summaryQuery.refetch()} />
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          <Card className="p-3 sm:p-5">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-xs">
                {summary.finalizedItem ? t("finalizedWage") : t("estimatedWage")}
              </p>
              <span className="hidden sm:inline-flex">
                <PayrollStatusBadge status={summary.periodStatus} />
              </span>
            </div>
            <p className="mt-1.5 text-lg font-bold text-[#2563EB] sm:mt-2 sm:text-2xl">
              {formatKrw(
                summary.finalizedItem
                  ? summary.finalizedItem.baseWageAmount
                  : summary.estimatedTotalBaseWage,
                locale,
              )}
            </p>
            <div className="mt-1 sm:hidden">
              <PayrollStatusBadge status={summary.periodStatus} />
            </div>
          </Card>

          <Card className="p-3 sm:p-5">
            <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-xs">
              {t("totalHours")}
            </p>
            <p className="mt-1.5 text-lg font-bold text-[#172033] sm:mt-2 sm:text-2xl">
              {formatDurationMinutes(summary.estimatedTotalMinutes, locale)}
            </p>
          </Card>

          <Card className="p-3 sm:p-5">
            <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-xs">
              {t("totalDays")}
            </p>
            <p className="mt-1.5 text-lg font-bold text-[#172033] sm:mt-2 sm:text-2xl">
              {summary.totalWorkingDays}
            </p>
          </Card>

          <Card className="p-3 sm:p-5">
            <p className="truncate text-[11px] font-medium text-[#64748B] sm:text-xs">
              {t("hourlyWage")}
            </p>
            <p className="mt-1.5 text-lg font-bold text-[#172033] sm:mt-2 sm:text-2xl">
              {summary.hourlyWage ? formatKrw(summary.hourlyWage, locale) : "—"}
            </p>
          </Card>
        </div>
      )}

      {/* Base wage notice */}
      <div className="flex items-start gap-2 rounded-xl border border-[#DBEAFE] bg-[#DBEAFE]/50 p-2.5 text-[11px] leading-relaxed text-[#1E40AF] sm:gap-2.5 sm:rounded-2xl sm:p-3.5 sm:text-xs">
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>{t("complianceNotice")}</p>
      </div>

      {/* Previous Monthly Payrolls */}
      <Card>
        <h2 className="mb-4 text-base font-semibold text-[#172033]">{t("previousPayrolls")}</h2>
        {historyQuery.isLoading ? (
          <TableSkeleton rows={3} />
        ) : historyQuery.isError ? (
          <ErrorState onRetry={() => void historyQuery.refetch()} />
        ) : (historyQuery.data?.items.length ?? 0) === 0 ? (
          <EmptyState title={t("noHistory")} />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {historyQuery.data?.items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setDetailId(item.id)}
                className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-[#F8FAFC] cursor-pointer"
              >
                <div>
                  <p className="text-sm font-semibold text-[#172033]">
                    {formatMonthYearLabel(item.year, item.month, locale)}
                  </p>
                  <p className="text-xs text-[#64748B]">
                    {formatDurationMinutes(item.totalWorkingMinutes, locale)} ·{" "}
                    {item.totalWorkingDays}d
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-sm font-bold text-[#172033]">
                    {formatKrw(item.baseWageAmount, locale)}
                  </span>
                  <PayrollStatusBadge
                    status={
                      item.paymentStatus === "PAID"
                        ? PayrollPeriodStatus.PAID
                        : PayrollPeriodStatus.FINALIZED
                    }
                  />
                </div>
              </button>
            ))}
          </div>
        )}
      </Card>

      <PaginationControls meta={historyQuery.data?.meta} onPageChange={setPage} />

      {/* Payroll Detail Dialog */}
      <Dialog
        open={Boolean(detailId)}
        onClose={() => setDetailId(null)}
        title={t("payrollDetails")}
        variant="sheet"
      >
        {detailQuery.isLoading ? (
          <TableSkeleton rows={3} />
        ) : detailQuery.data ? (
          <div className="space-y-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#172033]">
                {formatMonthYearLabel(detailQuery.data.year, detailQuery.data.month, locale)}
              </span>
              <PayrollStatusBadge
                status={
                  detailQuery.data.paymentStatus === "PAID"
                    ? PayrollPeriodStatus.PAID
                    : PayrollPeriodStatus.FINALIZED
                }
              />
            </div>

            <div className="space-y-2 rounded-xl bg-[#F4F6FA] p-3.5">
              <div className="flex justify-between">
                <span className="text-[#64748B]">{t("finalizedWage")}</span>
                <span className="font-bold text-[#2563EB]">
                  {formatKrw(detailQuery.data.baseWageAmount, locale)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#64748B]">{t("totalHours")}</span>
                <span className="font-medium">
                  {formatDurationMinutes(detailQuery.data.totalWorkingMinutes, locale)}
                </span>
              </div>
              {detailQuery.data.paidAt ? (
                <div className="flex justify-between">
                  <span className="text-[#64748B]">{t("paidAt")}</span>
                  <span className="font-medium">
                    {new Date(detailQuery.data.paidAt).toLocaleDateString(
                      locale === "ko" ? "ko-KR" : "en-US",
                      { timeZone: "Asia/Seoul" },
                    )}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="divide-y divide-[#E2E8F0]">
              {detailQuery.data.workLogs?.map((log) => (
                <div key={log.id} className="flex justify-between py-2.5 text-xs">
                  <span>
                    {log.workDate} ({formatDurationMinutes(log.workingMinutes, locale)})
                  </span>
                  <span className="font-semibold">{formatKrw(log.estimatedBaseWage, locale)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
