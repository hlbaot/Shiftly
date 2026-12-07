"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ChevronRight,
  Clock,
  ClipboardList,
  Inbox,
  Users,
  Wallet,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { WorkLogStatusBadge } from "@/components/common/status-badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { buildEmployeeColorMap, getEmployeeColor } from "@/lib/employee-colors";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";
import { useAuth } from "@/providers/auth-provider";
import { dashboardService } from "./dashboard.service";
import type { EmployeeChartPoint } from "./owner-dashboard-charts";
import { payrollService } from "@/features/payroll/payroll.service";
import { workLogsService } from "@/features/work-logs/work-logs.service";

function DashboardChartsSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      {[0, 1].map((idx) => (
        <Card key={idx}>
          <div className="mb-4 flex items-start justify-between gap-2">
            <div className="space-y-1.5">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-36" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
          <Skeleton className="h-64 w-full rounded-xl" />
        </Card>
      ))}
    </div>
  );
}

const OwnerDashboardCharts = dynamic(
  () => import("./owner-dashboard-charts").then((mod) => mod.OwnerDashboardCharts),
  {
    ssr: false,
    loading: () => <DashboardChartsSkeleton />,
  },
);

function useIsDesktop() {
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = (matches: boolean) => setIsDesktop(matches);
    update(media.matches);
    const onChange = (event: MediaQueryListEvent) => update(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return isDesktop;
}

function CompactEmptyState({ title }: { title: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-5 text-center sm:py-10">
      <div className="mb-2 flex h-8 w-8 items-center justify-center rounded-full bg-[#DBEAFE] text-[#2563EB] sm:mb-3 sm:h-12 sm:w-12">
        <Inbox className="h-4 w-4 sm:h-6 sm:w-6" aria-hidden="true" />
      </div>
      <p className="text-xs font-medium text-[#64748B] sm:text-sm sm:font-semibold sm:text-[#172033]">
        {title}
      </p>
    </div>
  );
}

function formatCompactWorkDate(workDate: string, currentYear: number): string {
  const prefix = `${currentYear}-`;
  return workDate.startsWith(prefix) ? workDate.slice(prefix.length) : workDate;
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
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";
  const { user } = useAuth();
  const isDesktop = useIsDesktop();

  const currentKst = getCurrentKstYearMonth();
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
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

  const recentLogsQuery = useQuery({
    queryKey: ["work-logs", "recent", bounds.from, bounds.to],
    queryFn: () => workLogsService.list({ page: 1, limit: 6, from: bounds.from, to: bounds.to }),
  });

  const summary = summaryQuery.data;
  const monthPayroll = monthPayrollQuery.data;

  const employeeColorMap = useMemo(
    () => buildEmployeeColorMap((monthPayroll?.employees ?? []).map((entry) => entry.employee.id)),
    [monthPayroll?.employees],
  );

  const { hoursByEmployee, earningsByEmployee, maxEmployeeWage, maxEmployeeMinutes } =
    useMemo(() => {
      const entries = monthPayroll?.employees ?? [];

      const points: EmployeeChartPoint[] = entries
        .map((entry) => {
          const minutes = entry.finalizedItem
            ? entry.finalizedItem.totalWorkingMinutes
            : entry.estimatedTotalMinutes;
          const wage = entry.finalizedItem
            ? entry.finalizedItem.baseWageAmount
            : entry.estimatedTotalBaseWage;
          const name = entry.employee.fullName;
          return {
            id: entry.employee.id,
            name,
            shortName: name.length > 10 ? `${name.slice(0, 9)}…` : name,
            username: entry.employee.username,
            minutes,
            hours: Number((minutes / 60).toFixed(2)),
            wage,
            workingDays: entry.totalWorkingDays,
            color: employeeColorMap.get(entry.employee.id)?.dot ?? "#2563EB",
          };
        })
        .filter((item) => item.minutes > 0 || item.wage > 0);

      let maxWage = 0;
      let maxMin = 0;
      for (const entry of entries) {
        if (entry.estimatedTotalBaseWage > maxWage) maxWage = entry.estimatedTotalBaseWage;
        if (entry.estimatedTotalMinutes > maxMin) maxMin = entry.estimatedTotalMinutes;
      }

      return {
        hoursByEmployee: [...points].sort(
          (a, b) => b.minutes - a.minutes || b.wage - a.wage || a.name.localeCompare(b.name),
        ),
        earningsByEmployee: [...points].sort(
          (a, b) => b.wage - a.wage || b.minutes - a.minutes || a.name.localeCompare(b.name),
        ),
        maxEmployeeWage: maxWage,
        maxEmployeeMinutes: maxMin,
      };
    }, [monthPayroll?.employees, employeeColorMap]);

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
  const recentItems = recentLogsQuery.data?.items ?? [];
  const employeeEntries = monthPayroll?.employees ?? [];

  return (
    <div className="space-y-3.5 pb-16 sm:space-y-6 sm:pb-0">
      {/* Compact mobile header / standard desktop header */}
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
            onChange={(e) => setSelectedPeriod(e.target.value)}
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

      {/* KPI Section: mobile 2-col compact grid (Payroll hero span-2) / tablet 2x2 / desktop 4-col */}
      {isLoading || !summary || !monthPayroll ? (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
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
            <Skeleton className="mt-1.5 h-3 w-24" />
          </div>
          <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-3 sm:col-span-1 sm:rounded-2xl sm:p-5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="mt-2 h-6 w-16 sm:mt-3 sm:h-7" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 xl:grid-cols-4">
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
            <p className="mt-0.5 truncate text-[11px] text-[#64748B] sm:hidden">
              {t("approvedHoursLabel", {
                hours: formatDurationMinutes(monthPayroll.approvedMinutes, locale),
              })}
            </p>
            <p className="mt-1 hidden text-xs text-[#64748B] sm:block">
              {t("approvedHoursLabel", {
                hours: formatDurationMinutes(monthPayroll.approvedMinutes, locale),
              })}{" "}
              ·{" "}
              {t("pendingHoursLabel", {
                hours: formatDurationMinutes(
                  monthPayroll.pendingMinutes + monthPayroll.correctionRequestedMinutes,
                  locale,
                ),
              })}
            </p>
          </Card>

          {/* Estimated Payroll: spans 2 cols and leads on mobile for clear hierarchy */}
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

          {/* Pending Reviews */}
          <Card
            className={`col-span-2 rounded-xl p-3 shadow-none sm:col-span-1 sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)] ${
              summary.pendingReviewsCount > 0
                ? "border-amber-200 bg-amber-50/40 sm:border-[#E2E8F0] sm:bg-white"
                : ""
            }`}
          >
            {/* Mobile compact row */}
            <div className="flex items-center justify-between gap-2 sm:hidden">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                    summary.pendingReviewsCount > 0
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : "bg-[#F1F5F9] text-[#64748B]"
                  }`}
                >
                  <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="truncate text-xs font-medium text-[#475569]">
                    {t("pendingReviews")}
                  </span>
                  {summary.pendingReviewsCount > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold tabular-nums text-[#92400E]">
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-amber-600"
                        aria-hidden="true"
                      />
                      {numberFormatter.format(summary.pendingReviewsCount)}
                    </span>
                  ) : (
                    <span className="text-sm font-semibold tabular-nums text-[#64748B]">
                      {numberFormatter.format(0)}
                    </span>
                  )}
                </div>
              </div>

              {summary.pendingReviewsCount > 0 ? (
                <Link
                  href="/owner/work-logs"
                  className="inline-flex min-h-[36px] shrink-0 items-center gap-0.5 rounded-lg px-2 text-xs font-semibold text-[#92400E] hover:bg-amber-100/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
                >
                  {t("reviewNow")}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : null}
            </div>

            {/* Tablet & Desktop standard KPI card */}
            <div className="hidden sm:block">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#64748B]">{t("pendingReviews")}</span>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                  <ClipboardList className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 whitespace-nowrap text-2xl font-bold tabular-nums text-[#172033]">
                {numberFormatter.format(summary.pendingReviewsCount)}
              </p>
              <Link
                href="/owner/work-logs"
                className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
              >
                {t("reviewNow")}
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      )}

      {/* Charts: lazy-loaded and mounted ONLY on desktop (>= 1024px) */}
      {isDesktop ? (
        <OwnerDashboardCharts
          hoursTitle={t("hoursTrend")}
          hoursHint={t("hoursTrendHint")}
          payrollTitle={t("payrollTrend")}
          payrollHint={t("payrollTrendHint")}
          monthLabel={monthLabel}
          hoursByEmployee={hoursByEmployee}
          earningsByEmployee={earningsByEmployee}
          isLoading={monthPayrollQuery.isLoading}
          emptyTitle={t("noRecords")}
          locale={locale}
          hoursLabel={t("chartHoursLabel")}
          payLabel={t("chartPayLabel")}
        />
      ) : (
        <div className="hidden lg:block">
          <DashboardChartsSkeleton />
        </div>
      )}

      {/* Recent work records & employee work summary */}
      <div className="grid gap-3.5 sm:gap-6 lg:grid-cols-2">
        {/* Recent Work Records */}
        <Card className="rounded-xl p-3.5 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
          <div className="mb-2 flex items-center justify-between sm:mb-4">
            <h2 className="text-sm font-semibold text-[#172033] sm:text-base">
              {t("recentRecords")}
            </h2>
            <Link
              href="/owner/work-logs"
              className="hidden text-xs font-medium text-[#2563EB] hover:underline sm:inline"
            >
              {tCommon("viewDetails")}
            </Link>
          </div>
          {recentLogsQuery.isLoading ? (
            <TableSkeleton rows={4} />
          ) : recentLogsQuery.isError ? (
            <ErrorState onRetry={() => void recentLogsQuery.refetch()} />
          ) : recentItems.length === 0 ? (
            <CompactEmptyState title={t("noRecords")} />
          ) : (
            <>
              <div className="divide-y divide-[#F1F5F9] sm:divide-[#E2E8F0]">
                {recentItems.map((log, idx) => (
                  <div
                    key={log.id}
                    className={`min-h-[60px] items-center justify-between gap-3 py-2.5 sm:py-3 ${
                      idx >= 4 ? "hidden sm:flex" : "flex"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-[#172033]">
                        {log.employee?.fullName ?? log.userId}
                      </p>
                      <p className="truncate text-xs tabular-nums text-[#64748B]">
                        <span className="sm:hidden">
                          {formatCompactWorkDate(log.workDate, currentKst.year)}
                        </span>
                        <span className="hidden sm:inline">{log.workDate}</span> · {log.startTime}–
                        {log.endTime} ({formatDurationMinutes(log.workingMinutes, locale)})
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[#172033]">
                        {formatKrw(log.estimatedBaseWage, locale)}
                      </span>
                      <WorkLogStatusBadge
                        status={log.status}
                        isLocked={log.isLocked}
                        compactOnMobile
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-1 border-t border-[#F1F5F9] pt-1 sm:hidden">
                <Link
                  href="/owner/work-logs"
                  className="flex min-h-[44px] w-full items-center justify-center gap-1 rounded-lg text-xs font-medium text-[#2563EB] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
                >
                  {t("viewAll")}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </Card>

        {/* Employee Work Summary */}
        <Card className="rounded-xl p-3.5 shadow-none sm:rounded-2xl sm:p-5 sm:shadow-[0_1px_2px_rgba(23,32,51,0.04)]">
          <div className="mb-2 flex items-center justify-between sm:mb-4">
            <h2 className="text-sm font-semibold text-[#172033] sm:text-base">
              {t("employeeSummary")}
            </h2>
            <Link
              href="/owner/payroll"
              className="hidden text-xs font-medium text-[#2563EB] hover:underline sm:inline"
            >
              {tCommon("viewDetails")}
            </Link>
          </div>
          {!monthPayroll || employeeEntries.length === 0 ? (
            <CompactEmptyState title={t("noRecords")} />
          ) : (
            <>
              <div className="divide-y divide-[#F1F5F9] sm:divide-[#E2E8F0]">
                {employeeEntries.map((entry, idx) => {
                  const color =
                    employeeColorMap.get(entry.employee.id) ?? getEmployeeColor(entry.employee.id);
                  const ratio =
                    maxEmployeeWage > 0
                      ? entry.estimatedTotalBaseWage / maxEmployeeWage
                      : maxEmployeeMinutes > 0
                        ? entry.estimatedTotalMinutes / maxEmployeeMinutes
                        : 0;
                  const barWidth = Math.max(0, Math.min(100, Math.round(ratio * 100)));

                  return (
                    <div
                      key={entry.employee.id}
                      className={`py-2.5 sm:py-3 ${idx >= 5 ? "hidden sm:block" : "block"}`}
                    >
                      <div className="flex min-h-[44px] items-center justify-between gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <span
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold sm:hidden"
                            style={{ backgroundColor: color.bg, color: color.text }}
                            aria-hidden="true"
                          >
                            {getEmployeeInitials(entry.employee.fullName)}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-[#172033]">
                              {entry.employee.fullName}
                            </p>
                            <p className="truncate text-xs tabular-nums text-[#64748B]">
                              {formatDurationMinutes(entry.estimatedTotalMinutes, locale)} ·{" "}
                              <span className="sm:hidden">
                                {t("daysWorked", { count: entry.totalWorkingDays })}
                              </span>
                              <span className="hidden sm:inline">{entry.totalWorkingDays}d</span>
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums text-[#172033]">
                          {formatKrw(entry.estimatedTotalBaseWage, locale)}
                        </span>
                      </div>
                      {/* Thin share progress bar on mobile & tablet (replaces charts) */}
                      <div
                        className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#F1F5F9] lg:hidden"
                        aria-hidden="true"
                      >
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${barWidth}%`, backgroundColor: color.dot }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 border-t border-[#F1F5F9] pt-1 sm:hidden">
                <Link
                  href="/owner/payroll"
                  className="flex min-h-[44px] w-full items-center justify-center gap-1 rounded-lg text-xs font-medium text-[#2563EB] hover:bg-[#F8FAFC] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30"
                >
                  {t("viewAll")}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </Card>
      </div>
    </div>
  );
}
