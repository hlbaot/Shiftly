import { Clock, Wallet } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDurationMinutes, formatKrw } from "@/lib/formatters";
import type { EmployeePayrollSummary } from "@/types/api.types";

export function EmployeeWorkSummary({
  summary,
  loading,
  onRetry,
}: {
  summary?: EmployeePayrollSummary;
  loading: boolean;
  onRetry?: () => void;
}) {
  const t = useTranslations("employee.work");
  const tCommon = useTranslations("common");
  const locale = useLocale() as "en" | "ko";

  return (
    <div
      className="mx-2.5 mb-2 shrink-0 rounded-xl border border-slate-200 bg-slate-50 sm:mx-4 sm:mb-3"
      aria-busy={loading}
    >
      {onRetry ? (
        <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 sm:px-3">
          <p className="text-xs text-red-700" role="status">
            {tCommon("loadError")}
          </p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            {tCommon("retry")}
          </Button>
        </div>
      ) : (
        <dl className="grid grid-cols-2 divide-x divide-slate-200">
          <div className="relative min-w-0 px-2 py-1.5 sm:py-2 sm:pr-3 sm:pl-[3.375rem]">
            <dt className="text-[11px] leading-tight font-medium text-slate-600 sm:text-xs">
              <span
                className="absolute top-1/2 left-3 hidden size-8 -translate-y-1/2 place-items-center rounded-lg bg-emerald-100 text-emerald-700 sm:grid"
                aria-hidden="true"
              >
                <Wallet className="size-4" />
              </span>
              {t("monthlySummaryWage")}
            </dt>
            <dd className="mt-0.5 text-base leading-5 font-bold break-words text-emerald-700 tabular-nums sm:text-lg">
              {loading ? (
                <Skeleton className="my-0.5 h-4 w-14" />
              ) : (
                formatKrw(summary?.estimatedTotalBaseWage ?? 0, locale)
              )}
            </dd>
          </div>
          <div className="relative min-w-0 px-2 py-1.5 sm:py-2 sm:pr-3 sm:pl-[3.375rem]">
            <dt className="text-[11px] leading-tight font-medium text-slate-600 sm:text-xs">
              <span
                className="absolute top-1/2 left-3 hidden size-8 -translate-y-1/2 place-items-center rounded-lg bg-blue-100 text-blue-700 sm:grid"
                aria-hidden="true"
              >
                <Clock className="size-4" />
              </span>
              {t("monthlySummaryHours")}
            </dt>
            <dd className="mt-0.5 text-base leading-5 font-bold break-words text-slate-900 tabular-nums sm:text-lg">
              {loading ? (
                <Skeleton className="my-0.5 h-4 w-14" />
              ) : (
                formatDurationMinutes(summary?.estimatedTotalMinutes ?? 0, locale)
              )}
            </dd>
          </div>
        </dl>
      )}
    </div>
  );
}
