"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Building2,
  Clock,
  Mail,
  MapPin,
  Phone,
  UserRound,
  Users,
  Wallet,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Select } from "@/components/ui/input";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { adminService } from "@/features/admin/admin.service";
import { Link } from "@/i18n/navigation";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel, getCurrentKstYearMonth } from "@/lib/kst";

export function AdminBranchDetailView({ ownerId }: { ownerId: string }) {
  const t = useTranslations("admin.owners");
  const tDetail = useTranslations("admin.owners.detail");
  const tStatus = useTranslations("status");
  const locale = useLocale() as "en" | "ko";

  const currentKst = getCurrentKstYearMonth();
  const [selectedPeriod, setSelectedPeriod] = useState(
    `${currentKst.year}-${String(currentKst.month).padStart(2, "0")}`,
  );
  const [selYear, selMonth] = selectedPeriod.split("-").map(Number);
  const year = selYear ?? currentKst.year;
  const month = selMonth ?? currentKst.month;
  const monthLabel = formatMonthYearLabel(year, month, locale);

  const monthOptions = Array.from({ length: 12 }).map((_, idx) => {
    const d = new Date(Date.UTC(currentKst.year, currentKst.month - 1 - idx, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    return {
      value: `${y}-${String(m).padStart(2, "0")}`,
      label: formatMonthYearLabel(y, m, locale),
    };
  });

  const detailQuery = useQuery({
    queryKey: ["admin", "owner-detail", ownerId, year, month],
    queryFn: () => adminService.getOwnerDetail(ownerId, { year, month }),
  });

  if (detailQuery.isError) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/owners"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" />
          {tDetail("backToBranches")}
        </Link>
        <ErrorState onRetry={() => void detailQuery.refetch()} />
      </div>
    );
  }

  if (detailQuery.isLoading || !detailQuery.data) {
    return (
      <div className="space-y-5">
        <div className="h-5 w-32 animate-pulse rounded bg-slate-200" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <TableSkeleton rows={5} />
      </div>
    );
  }

  const { owner, branchTotals, employees } = detailQuery.data;

  return (
    <div className="space-y-5 pb-12 sm:space-y-6 sm:pb-0">
      {/* Top back link + Branch title & Month selector */}
      <div className="space-y-3">
        <Link
          href="/admin/owners"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {tDetail("backToBranches")}
        </Link>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-xl font-bold tracking-tight text-[#172033] sm:text-2xl">
                {owner.branch?.name || t("noBranchName")}
              </h1>
              <Badge variant={owner.isActive ? "mint" : "rose"}>
                {owner.isActive ? tStatus("active") : tStatus("inactive")}
              </Badge>
            </div>
            {owner.branch?.address || owner.branch?.phone ? (
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B] sm:text-sm">
                {owner.branch?.address ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {owner.branch.address}
                  </span>
                ) : null}
                {owner.branch?.phone ? (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    {owner.branch.phone}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="w-44 shrink-0">
            <Select
              aria-label={monthLabel}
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
        </div>
      </div>

      {/* Manager Info Card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
              <UserRound className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wide text-[#64748B]">
                {tDetail("managerInfo")}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                <p className="text-base font-semibold text-[#172033]">{owner.fullName}</p>
                <span className="text-sm text-[#64748B]">@{owner.username}</span>
                {owner.mustChangePassword ? (
                  <Badge variant="amber">{tStatus("tempPassword")}</Badge>
                ) : null}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
                {owner.phone ? (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {owner.phone}
                  </span>
                ) : null}
                {owner.email ? (
                  <span className="inline-flex items-center gap-1">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {owner.email}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Branch KPI Summary */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
              {tDetail("activeStaff")}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-xl font-bold tabular-nums text-[#172033] sm:text-2xl">
            {branchTotals.activeEmployees}
            <span className="ml-1 text-xs font-normal text-[#64748B]">
              / {branchTotals.totalEmployees}
            </span>
          </p>
        </Card>

        <Card className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
              {tDetail("monthHours", { month: monthLabel })}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#166534]">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033] sm:text-2xl">
            {formatDurationMinutes(branchTotals.periodWorkingMinutes, locale)}
          </p>
        </Card>

        <Card className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
              {tDetail("monthPayroll", { month: monthLabel })}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB]">
              <Wallet className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-emerald-700 sm:text-2xl">
            {formatKrw(branchTotals.periodEstimatedBaseWage, locale)}
          </p>
        </Card>

        <Card className="p-3.5 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-medium text-[#64748B] sm:text-sm">
              {tDetail("totalHoursAllTime")}
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#F1F5F9] text-[#475569]">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 whitespace-nowrap text-xl font-bold tabular-nums text-[#172033] sm:text-2xl">
            {formatDurationMinutes(branchTotals.allTimeWorkingMinutes, locale)}
          </p>
        </Card>
      </div>

      {/* Employees Table (Desktop) & Compact Rows (Mobile) */}
      <Card className="overflow-hidden p-0">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3.5 sm:px-5">
          <h2 className="text-base font-semibold text-[#172033]">
            {tDetail("employeesTitle")}{" "}
            <span className="text-sm font-normal text-[#64748B]">({employees.length})</span>
          </h2>
        </div>

        {employees.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-10 text-center">
            <Users className="h-9 w-9 text-[#94A3B8]" aria-hidden="true" />
            <p className="mt-2 text-sm text-[#64748B]">{tDetail("employeesEmpty")}</p>
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold uppercase tracking-wide text-[#64748B]">
                  <tr>
                    <th className="px-5 py-3">{tDetail("employeeColumn")}</th>
                    <th className="px-5 py-3 text-right">{tDetail("hourlyWageColumn")}</th>
                    <th className="px-5 py-3 text-right">
                      {tDetail("monthHoursColumn", { month: monthLabel })}
                    </th>
                    <th className="px-5 py-3 text-right">{tDetail("monthWageColumn")}</th>
                    <th className="px-5 py-3 text-right">{tDetail("allTimeHoursColumn")}</th>
                    <th className="px-5 py-3 text-right">{tDetail("statusColumn")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-[#F8FAFC]/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#172033]">{emp.fullName}</p>
                        <p className="text-xs text-[#64748B]">
                          @{emp.username}
                          {emp.phone ? ` · ${emp.phone}` : ""}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium tabular-nums text-[#172033]">
                        {emp.hourlyWage != null
                          ? tDetail("perHour", { wage: formatKrw(emp.hourlyWage, locale) })
                          : tDetail("wageNotSet")}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right tabular-nums text-[#172033]">
                        <span className="font-medium">
                          {formatDurationMinutes(emp.periodWorkingMinutes, locale)}
                        </span>
                        <span className="ml-1.5 text-xs text-[#64748B]">
                          ({tDetail("daysCount", { count: emp.periodWorkingDays })})
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold tabular-nums text-emerald-700">
                        {formatKrw(emp.periodEstimatedBaseWage, locale)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium tabular-nums text-[#475569]">
                        {formatDurationMinutes(emp.allTimeWorkingMinutes, locale)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Badge variant={emp.isActive ? "mint" : "rose"}>
                          {emp.isActive ? tStatus("active") : tStatus("inactive")}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Divider List */}
            <div className="divide-y divide-[#F1F5F9] md:hidden">
              {employees.map((emp) => (
                <div key={emp.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#172033]">{emp.fullName}</p>
                      <p className="truncate text-xs text-[#64748B]">
                        @{emp.username}
                        {emp.phone ? ` · ${emp.phone}` : ""}
                      </p>
                    </div>
                    <Badge variant={emp.isActive ? "mint" : "rose"}>
                      {emp.isActive ? tStatus("active") : tStatus("inactive")}
                    </Badge>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-lg bg-[#F8FAFC] p-2.5 text-xs">
                    <div>
                      <p className="text-[#64748B]">{tDetail("hourlyWageColumn")}</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-[#172033]">
                        {emp.hourlyWage != null
                          ? tDetail("perHour", { wage: formatKrw(emp.hourlyWage, locale) })
                          : tDetail("wageNotSet")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[#64748B]">{tDetail("monthWageColumn")}</p>
                      <p className="mt-0.5 font-semibold tabular-nums text-emerald-700">
                        {formatKrw(emp.periodEstimatedBaseWage, locale)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#64748B]">
                        {tDetail("monthHoursColumn", { month: monthLabel })}
                      </p>
                      <p className="mt-0.5 font-medium tabular-nums text-[#172033]">
                        {formatDurationMinutes(emp.periodWorkingMinutes, locale)} ·{" "}
                        {tDetail("daysCount", { count: emp.periodWorkingDays })}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[#64748B]">{tDetail("allTimeHoursColumn")}</p>
                      <p className="mt-0.5 font-medium tabular-nums text-[#475569]">
                        {formatDurationMinutes(emp.allTimeWorkingMinutes, locale)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
