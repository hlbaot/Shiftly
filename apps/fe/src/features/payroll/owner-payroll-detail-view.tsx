"use client";

import { PayrollPeriodStatus } from "@shiftly/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { EmptyState } from "@/components/common/empty-state";
import { ErrorState } from "@/components/common/error-state";
import { PageHeader } from "@/components/common/page-header";
import { PayrollStatusBadge } from "@/components/common/status-badge";
import { Card } from "@/components/ui/card";
import { CardSkeleton, TableSkeleton } from "@/components/ui/skeleton";
import { Link } from "@/i18n/navigation";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import { formatMonthYearLabel } from "@/lib/kst";
import { payrollService } from "./payroll.service";

export function OwnerPayrollDetailView({ payrollId }: { payrollId: string }) {
  const t = useTranslations("owner.payroll");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";

  const detailQuery = useQuery({
    queryKey: ["payroll", "detail", payrollId],
    queryFn: () => payrollService.getById(payrollId),
  });

  if (detailQuery.isLoading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return <ErrorState onRetry={() => void detailQuery.refetch()} />;
  }

  const item = detailQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/owner/payroll"
          className="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#172033]"
        >
          <ArrowLeft className="h-4 w-4" />
          {tCommon("back")}
        </Link>
        <PageHeader
          title={`${item.user?.fullName ?? ""} · ${formatMonthYearLabel(item.year, item.month, locale)}`}
          description={t("detailTitle")}
          actions={
            <PayrollStatusBadge
              status={
                item.paymentStatus === "PAID"
                  ? PayrollPeriodStatus.PAID
                  : PayrollPeriodStatus.FINALIZED
              }
            />
          }
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-xs font-medium text-[#64748B]">{t("totalPayroll")}</p>
          <p className="mt-2 text-2xl font-bold text-[#172033]">
            {formatKrw(item.baseWageAmount, locale)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[#64748B]">{t("totalHours")}</p>
          <p className="mt-2 text-2xl font-bold text-[#172033]">
            {formatDurationMinutes(item.totalWorkingMinutes, locale)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-medium text-[#64748B]">{t("workingDays")}</p>
          <p className="mt-2 text-2xl font-bold text-[#172033]">{item.totalWorkingDays}</p>
        </Card>
      </div>

      <Card>
        <h2 className="mb-4 text-base font-semibold text-[#172033]">{t("dailyBreakdown")}</h2>
        {(item.workLogs?.length ?? 0) === 0 ? (
          <EmptyState title={tCommon("noData")} />
        ) : (
          <div className="divide-y divide-[#E2E8F0]">
            {item.workLogs?.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium text-[#172033]">{log.workDate}</p>
                  <p className="text-xs text-[#64748B]">
                    {formatDurationMinutes(log.workingMinutes, locale)} @{" "}
                    {formatKrw(log.hourlyWageSnapshot, locale)}
                  </p>
                </div>
                <span className="font-semibold text-[#172033]">
                  {formatKrw(log.estimatedBaseWage, locale)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
