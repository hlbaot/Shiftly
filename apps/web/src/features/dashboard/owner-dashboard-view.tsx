"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Clock, ClipboardList, Users, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { WorkLogStatusBadge } from "@/components/common/status-badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { buildEmployeeColorMap } from "@/lib/employee-colors";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth, getMonthBoundsYmd } from "@/lib/kst";
import { useAuth } from "@/providers/auth-provider";
import { dashboardService } from "./dashboard.service";
import { payrollService } from "@/features/payroll/payroll.service";
import { workLogsService } from "@/features/work-logs/work-logs.service";

interface EmployeeChartPoint {
  id: string;
  name: string;
  shortName: string;
  username: string;
  minutes: number;
  hours: number;
  wage: number;
  workingDays: number;
  color: string;
}

function EmployeeChartTooltip({
  active,
  payload,
  locale,
  hoursLabel,
  payLabel,
}: {
  active?: boolean;
  payload?: Array<{ payload?: EmployeeChartPoint }>;
  locale: "en" | "ko";
  hoursLabel: string;
  payLabel: string;
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) return null;

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-2.5 text-xs shadow-lg">
      <div className="mb-1.5 flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.color }}
        />
        <div className="min-w-0">
          <p className="font-semibold text-[#172033]">{item.name}</p>
          <p className="text-[11px] text-[#64748B]">@{item.username}</p>
        </div>
      </div>
      <div className="space-y-1 border-t border-[#F1F5F9] pt-1.5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">{hoursLabel}</span>
          <span className="font-semibold text-[#172033]">
            {formatDurationMinutes(item.minutes, locale)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#64748B]">{payLabel}</span>
          <span className="font-semibold text-[#172033]">{formatKrw(item.wage, locale)}</span>
        </div>
      </div>
    </div>
  );
}

function EmployeeMetricChartCard({
  title,
  hint,
  monthLabel,
  data,
  dataKey,
  yAxisWidth,
  tickFormatter,
  isLoading,
  emptyTitle,
  locale,
  hoursLabel,
  payLabel,
}: {
  title: string;
  hint: string;
  monthLabel: string;
  data: EmployeeChartPoint[];
  dataKey: "hours" | "wage";
  yAxisWidth: number;
  tickFormatter: (value: number) => string;
  isLoading: boolean;
  emptyTitle: string;
  locale: "en" | "ko";
  hoursLabel: string;
  payLabel: string;
}) {
  return (
    <Card>
      <div className="mb-4 flex items-start justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-[#172033]">{title}</h2>
          <p className="text-xs text-[#64748B]">{hint}</p>
        </div>
        <span className="shrink-0 rounded-full bg-[#F1F5F9] px-2.5 py-1 text-xs font-medium text-[#475569]">
          {monthLabel}
        </span>
      </div>
      {isLoading ? (
        <TableSkeleton rows={4} />
      ) : data.length === 0 ? (
        <EmptyState title={emptyTitle} />
      ) : (
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis
                dataKey="shortName"
                interval={0}
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={{ stroke: "#CBD5E1" }}
                tickLine={false}
              />
              <YAxis
                width={yAxisWidth}
                tick={{ fontSize: 12, fill: "#64748B" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={tickFormatter}
              />
              <Tooltip
                cursor={{ fill: "#F1F5F9" }}
                content={
                  <EmployeeChartTooltip
                    locale={locale}
                    hoursLabel={hoursLabel}
                    payLabel={payLabel}
                  />
                }
              />
              <Bar dataKey={dataKey} maxBarSize={48} radius={[6, 6, 0, 0]}>
                {data.map((entry) => (
                  <Cell key={entry.id} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </Card>
  );
}

export function OwnerDashboardView() {
  const t = useTranslations("owner.dashboard");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";
  const { user } = useAuth();

  const currentKst = getCurrentKstYearMonth();
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;
  const bounds = getMonthBoundsYmd(year, month);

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

  const { hoursByEmployee, earningsByEmployee } = useMemo(() => {
    const entries = monthPayroll?.employees ?? [];
    const colorMap = buildEmployeeColorMap(entries.map((entry) => entry.employee.id));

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
          color: colorMap.get(entry.employee.id)?.dot ?? "#2563EB",
        };
      })
      .filter((item) => item.minutes > 0 || item.wage > 0);

    return {
      hoursByEmployee: [...points].sort(
        (a, b) => b.minutes - a.minutes || b.wage - a.wage || a.name.localeCompare(b.name),
      ),
      earningsByEmployee: [...points].sort(
        (a, b) => b.wage - a.wage || b.minutes - a.minutes || a.name.localeCompare(b.name),
      ),
    };
  }, [monthPayroll?.employees]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("welcome", { name: user?.fullName ?? "" })}
        description={t("subtitle")}
        actions={
          <div className="w-48">
            <Select
              aria-label="Select month"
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

      {isLoading || !summary || !monthPayroll ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Card>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#64748B]">{t("activeEmployees")}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
                <Users className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold text-[#172033]">{summary.activeEmployeesCount}</p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#64748B]">{t("totalHours")}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold text-[#172033]">
              {formatDurationMinutes(monthPayroll.estimatedTotalMinutes, locale)}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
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

          <Card>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#64748B]">{t("estimatedPayroll")}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
                <Wallet className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold text-[#172033]">
              {formatKrw(monthPayroll.estimatedTotalBaseWage, locale)}
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              {formatMonthYearLabel(year, month, locale)}
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#64748B]">{t("pendingReviews")}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#92400E]">
                <ClipboardList className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-bold text-[#172033]">{summary.pendingReviewsCount}</p>
            <Link
              href="/owner/work-logs"
              className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
            >
              {t("reviewNow")}
              <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        </div>
      )}

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <EmployeeMetricChartCard
          title={t("hoursTrend")}
          hint={t("hoursTrendHint")}
          monthLabel={formatMonthYearLabel(year, month, locale)}
          data={hoursByEmployee}
          dataKey="hours"
          yAxisWidth={52}
          tickFormatter={(value) => (locale === "ko" ? `${value}시간` : `${value}h`)}
          isLoading={monthPayrollQuery.isLoading}
          emptyTitle={t("noRecords")}
          locale={locale}
          hoursLabel={t("chartHoursLabel")}
          payLabel={t("chartPayLabel")}
        />
        <EmployeeMetricChartCard
          title={t("payrollTrend")}
          hint={t("payrollTrendHint")}
          monthLabel={formatMonthYearLabel(year, month, locale)}
          data={earningsByEmployee}
          dataKey="wage"
          yAxisWidth={80}
          tickFormatter={(value) => formatKrw(value, locale)}
          isLoading={monthPayrollQuery.isLoading}
          emptyTitle={t("noRecords")}
          locale={locale}
          hoursLabel={t("chartHoursLabel")}
          payLabel={t("chartPayLabel")}
        />
      </div>

      {/* Recent work records & employee work summary */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#172033]">{t("recentRecords")}</h2>
            <Link
              href="/owner/work-logs"
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              {tCommon("viewDetails")}
            </Link>
          </div>
          {recentLogsQuery.isLoading ? (
            <TableSkeleton rows={4} />
          ) : recentLogsQuery.isError ? (
            <ErrorState onRetry={() => void recentLogsQuery.refetch()} />
          ) : (recentLogsQuery.data?.items.length ?? 0) === 0 ? (
            <EmptyState title={t("noRecords")} />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {recentLogsQuery.data?.items.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#172033]">
                      {log.employee?.fullName ?? log.userId}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {log.workDate} · {log.startTime}–{log.endTime} (
                      {formatDurationMinutes(log.workingMinutes, locale)})
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="text-sm font-semibold text-[#172033]">
                      {formatKrw(log.estimatedBaseWage, locale)}
                    </span>
                    <WorkLogStatusBadge status={log.status} isLocked={log.isLocked} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#172033]">{t("employeeSummary")}</h2>
            <Link
              href="/owner/payroll"
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              {tCommon("viewDetails")}
            </Link>
          </div>
          {!monthPayroll || monthPayroll.employees.length === 0 ? (
            <EmptyState title={t("noRecords")} />
          ) : (
            <div className="divide-y divide-[#E2E8F0]">
              {monthPayroll.employees.map((entry) => (
                <div
                  key={entry.employee.id}
                  className="flex items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#172033]">
                      {entry.employee.fullName}
                    </p>
                    <p className="text-xs text-[#64748B]">
                      {formatDurationMinutes(entry.estimatedTotalMinutes, locale)} ·{" "}
                      {entry.totalWorkingDays}d
                    </p>
                  </div>
                  <span className="shrink-0 text-sm font-semibold text-[#172033]">
                    {formatKrw(entry.estimatedTotalBaseWage, locale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
