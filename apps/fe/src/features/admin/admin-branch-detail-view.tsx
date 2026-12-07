"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Mail, MapPin, Phone, UserRound, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { ErrorState } from "@/components/common/error-state";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { adminService } from "@/features/admin/admin.service";
import { Link } from "@/i18n/navigation";
import { formatKrw } from "@/lib/formatters";

export function AdminBranchDetailView({ ownerId }: { ownerId: string }) {
  const t = useTranslations("admin.owners");
  const tDetail = useTranslations("admin.owners.detail");
  const tStatus = useTranslations("status");
  const locale = useLocale() as "en" | "ko";

  const detailQuery = useQuery({
    queryKey: ["admin", "owner-detail", ownerId],
    queryFn: () => adminService.getOwnerDetail(ownerId),
  });

  if (detailQuery.isError) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/owners"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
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
        <CardSkeleton />
        <TableSkeleton rows={5} />
      </div>
    );
  }

  const { owner, branchTotals, employees } = detailQuery.data;

  return (
    <div className="space-y-4 pb-12 sm:space-y-6 sm:pb-0">
      {/* Top back link + Branch title */}
      <div className="space-y-2.5">
        <Link
          href="/admin/owners"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {tDetail("backToBranches")}
        </Link>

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
      </div>

      {/* Manager Info + Active Staff Count */}
      <div className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <Card className="p-4 sm:col-span-2 sm:p-5">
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
              {owner.phone || owner.email ? (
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
              ) : null}
            </div>
          </div>
        </Card>

        <Card className="flex items-center justify-between p-4 sm:flex-col sm:items-stretch sm:justify-between sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#64748B] sm:text-sm">
              {tDetail("activeStaff")}
            </span>
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#DBEAFE] text-[#2563EB] sm:flex">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="text-2xl font-bold tabular-nums text-[#172033] sm:mt-2 sm:text-3xl">
            {branchTotals.activeEmployees}
            <span className="ml-1 text-sm font-normal text-[#64748B]">
              / {branchTotals.totalEmployees}
            </span>
          </p>
        </Card>
      </div>

      {/* Employees Table (Desktop) & Compact Rows (Mobile) — Hourly Wage & Status only */}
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
                      <td className="whitespace-nowrap px-5 py-3.5 text-right font-semibold tabular-nums text-[#172033]">
                        {emp.hourlyWage != null
                          ? tDetail("perHour", { wage: formatKrw(emp.hourlyWage, locale) })
                          : tDetail("wageNotSet")}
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
                <div key={emp.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#172033]">{emp.fullName}</p>
                    <p className="truncate text-xs text-[#64748B]">
                      @{emp.username}
                      {emp.phone ? ` · ${emp.phone}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-[#172033]">
                      {emp.hourlyWage != null
                        ? tDetail("perHour", { wage: formatKrw(emp.hourlyWage, locale) })
                        : tDetail("wageNotSet")}
                    </span>
                    <Badge variant={emp.isActive ? "mint" : "rose"}>
                      {emp.isActive ? tStatus("active") : tStatus("inactive")}
                    </Badge>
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
